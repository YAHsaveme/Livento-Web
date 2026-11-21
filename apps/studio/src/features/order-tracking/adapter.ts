import type {
  CountMode,
  CoverageState,
  OrderCloser,
  OrderClosers,
  OrderCodeRow,
  OrderSettings,
  OrderSettingsBody,
  OrderSettingsCode,
  OrderSettingsProduct,
  OrderTracking,
} from "./types";

// Default OFF: only the exact string "true" turns the feature on (no API call, no UI otherwise).
export function orderTrackingFlag(value: unknown = import.meta.env?.VITE_ORDER_TRACKING_ENABLED) {
  return value === "true";
}

export const NOT_SOLD_LABEL = "Chưa xác nhận bán";
export const MISSING_QUANTITY_NOTE = "Thiếu số lượng = 1";
export const countLabel = (mode: CountMode) => (mode === "comments" ? "lượt chốt" : "người chốt");
export const sampleComment = (code: string) => `Chốt ${code || "A01"} 1`;
// Codes saved but the switch still off: nothing is counted and the live panel stays empty, which
// looked like a bug in the 2026-11-02 live test. Say it where the codes are entered — as neutral
// guidance (C2): with the switch auto-arming on a session's first code, an off state with saved
// codes is the owner's own choice, so no error tone anywhere.
export const ORDER_OFF_NOTICE =
  "Mã chốt đã lưu nhưng ghi nhận chưa bật, nên bình luận chốt chưa được đếm. Bật công tắc “Ghi nhận chốt qua comment” rồi bấm “Lưu cài đặt chốt qua comment”.";
export const orderOffNotice = (savedEnabled: boolean, savedHasCode: boolean): string | null =>
  !savedEnabled && savedHasCode ? ORDER_OFF_NOTICE : null;
// null = the API did not send both additive totals: unknown, never shown as 0.
export const needsCheckTotal = (t: OrderTracking): number | null =>
  t.needs_info_total === null || t.needs_review_total === null
    ? null
    : t.needs_info_total + t.needs_review_total;

// ---- parsing: every field and type is checked; any violation is an outage, never zeros -----

const bad = () => Object.assign(new Error("bad order tracking response"), { code: "BAD_SHAPE" });
const obj = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw bad();
  return v as Record<string, unknown>;
};
const arr = (v: unknown): unknown[] => {
  if (!Array.isArray(v)) throw bad();
  return v;
};
const count = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0) throw bad();
  return v;
};
const bool = (v: unknown): boolean => {
  if (typeof v !== "boolean") throw bad();
  return v;
};
const str = (v: unknown): string => {
  if (typeof v !== "string") throw bad();
  return v;
};
const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T => {
  if (!allowed.includes(v as T)) throw bad();
  return v as T;
};
const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const time = (v: unknown): string => {
  if (typeof v !== "string" || !RFC3339.test(v) || Number.isNaN(Date.parse(v))) throw bad();
  return v;
};
const optTime = (v: unknown): string | null => (v === null ? null : time(v));
// The contract calls the session-wide totals "additive": absent = unknown (null), wrong type = bad.
const additive = (v: unknown): number | null => (v === undefined ? null : count(v));

const COVERAGE: readonly CoverageState[] = [
  "not_started",
  "paused",
  "live",
  "draining",
  "complete",
];
const MODES: readonly CountMode[] = ["people", "comments"];
export const SESSION_STATUSES = [
  "draft",
  "scheduled",
  "preparing",
  "ready",
  "live",
  "paused",
  "ending",
  "ended",
  "canceled",
  "failed",
] as const;

export function parseTracking(raw: unknown): OrderTracking {
  const d = obj(raw);
  const mode = oneOf(d.count_mode, MODES);
  const per_code: OrderCodeRow[] = arr(d.per_code).map((item) => {
    const r = obj(item);
    // One of people/comments per mode, never both.
    if ((mode === "people" ? r.comments : r.people) !== undefined) throw bad();
    return {
      code: str(r.code),
      product_name: str(r.product_name),
      count: count(mode === "people" ? r.people : r.comments),
      quantity: count(r.quantity),
      needs_info: count(r.needs_info),
      needs_review: count(r.needs_review),
      accepting: bool(r.accepting),
    };
  });
  const c = obj(d.coverage);
  str(d.primary_label); // type-checked only; the UI label follows count_mode
  return {
    enabled: bool(d.enabled),
    count_mode: mode,
    primary_count: count(d.primary_count),
    quantity_total: count(d.quantity_total),
    needs_info_total: additive(d.needs_info_total),
    needs_review_total: additive(d.needs_review_total),
    per_code,
    coverage: {
      state: oneOf(c.state, COVERAGE),
      tracking_started_at: optTime(c.tracking_started_at),
      last_recorded_at: optTime(c.last_recorded_at),
      expires_at: optTime(c.expires_at),
    },
    watermark: count(d.watermark),
    read_at: time(d.read_at),
  };
}

const product = (v: unknown): OrderSettingsProduct => {
  const r = obj(v);
  return {
    session_product_id: str(r.session_product_id),
    product_id: str(r.product_id),
    product_name: str(r.product_name),
  };
};

export function parseSettings(raw: unknown): OrderSettings {
  const d = obj(raw);
  return {
    enabled: bool(d.enabled),
    editable: bool(d.editable),
    session_status: oneOf(d.session_status, SESSION_STATUSES),
    tracking_started_at: optTime(d.tracking_started_at),
    expires_at: optTime(d.expires_at),
    codes: arr(d.codes).map((v): OrderSettingsCode => ({
      ...product(v),
      code: str(obj(v).code),
      accepting: bool(obj(v).accepting),
    })),
    products: arr(d.products).map(product),
  };
}

// ---- settings form -------------------------------------------------------------------------

export interface CodeDraft {
  session_product_id: string;
  product_name: string;
  code: string;
  accepting: boolean;
}

// One row per session product, prefilled with its saved code.
export function draftsFrom(s: OrderSettings): CodeDraft[] {
  const byID = new Map(s.codes.map((c) => [c.session_product_id, c]));
  return s.products.map((p) => ({
    session_product_id: p.session_product_id,
    product_name: p.product_name,
    code: byID.get(p.session_product_id)?.code ?? "",
    accepting: byID.get(p.session_product_id)?.accepting ?? true,
  }));
}

export const normalizeCode = (code: string) => code.trim().toUpperCase();
const CODE_RE = /^[A-Z][A-Z0-9]{1,7}$/;

// Empty = this product has no code. Otherwise the server rule, checked here first.
export function codeErrors(drafts: CodeDraft[]): Record<string, string> {
  const errors: Record<string, string> = {};
  const seen = new Map<string, number>();
  for (const d of drafts) {
    const c = normalizeCode(d.code);
    if (c) seen.set(c, (seen.get(c) ?? 0) + 1);
  }
  for (const d of drafts) {
    const c = normalizeCode(d.code);
    if (!c) continue;
    if (!CODE_RE.test(c))
      errors[d.session_product_id] = "Mã 2-8 ký tự, chỉ chữ A-Z và số, bắt đầu bằng chữ.";
    else if ((seen.get(c) ?? 0) > 1) errors[d.session_product_id] = "Mã bị trùng trong phiên.";
  }
  return errors;
}

export function settingsBody(enabled: boolean, drafts: CodeDraft[]): OrderSettingsBody {
  return {
    enabled,
    codes: drafts
      .filter((d) => normalizeCode(d.code))
      .map((d) => ({
        session_product_id: d.session_product_id,
        code: normalizeCode(d.code),
        accepting: d.accepting,
      })),
  };
}

// "Never had a saved code" — read from the SERVER answer only (settings.codes), the same rule the
// viewer-syntax block follows: drafts say what the owner is typing, saved codes say what exists.
export const hasSavedCode = (codes: readonly OrderSettingsCode[]): boolean =>
  codes.some((c) => normalizeCode(c.code));

// C2: a session's FIRST code implies the owner wants tracking on, so the form flips its own
// switch (the owner still saves it — nothing is sent to the API here). "First" is judged on the
// server answer: a session that already has saved codes with the switch off is the owner's own
// choice and stays off. `manualOff` latches a hand-turned-off switch for the whole editing
// session, so later edits never force it back on.
export function autoEnableOnFirstCode(
  savedHasCode: boolean,
  draftHasCode: boolean,
  enabled: boolean,
  manualOff: boolean,
): boolean {
  return draftHasCode && !enabled && !savedHasCode && !manualOff;
}

// ---- viewer syntax block --------------------------------------------------------------------

// The "Cú pháp cho người xem" block: what a viewer types, one line per SAVED code. It follows the
// server answer only (settings.codes), never the editor's draft: saved is what viewers can type.
export interface ViewerSyntaxLine {
  session_product_id: string;
  code: string;
  name: string;
  example: string;
}

export const VIEWER_SYNTAX_RULE = "Chốt <mã> <số lượng>";

// Saved order kept, codes normalized; a product without a code (blank) drops out. The example
// reuses sampleComment so the block and the per-row copy button show the same string.
export function viewerSyntaxLines(codes: readonly OrderSettingsCode[]): ViewerSyntaxLine[] {
  return codes
    .map((c) => ({
      session_product_id: c.session_product_id,
      code: normalizeCode(c.code),
      name: c.product_name,
    }))
    .filter((c) => c.code)
    .map((c) => ({ ...c, example: sampleComment(c.code) }));
}

// The ready-to-paste paragraph: the rule once, then "MÃ: tên" per saved code. Empty = no saved
// code, so the caller hides the block and its copy button together.
export function viewerSyntaxCopyText(codes: readonly OrderSettingsCode[]): string {
  const lines = viewerSyntaxLines(codes);
  if (lines.length === 0) return "";
  const entries = lines.map((l) => `${l.code}: ${l.name || "Sản phẩm"}`).join(". ");
  return `Muốn chốt: bình luận “${VIEWER_SYNTAX_RULE}”. ${entries}.`;
}

// What may change, from the SERVER answer only (editable + session_status), never from the
// editor's own draft rules: "codes" = everything (pre-live), "toggles" = switch and per-code
// accepting (live/paused), "closed" = nothing (ended, or any state the server does not open).
export type SettingsAccess = "codes" | "toggles" | "closed";
export function settingsAccess(s: OrderSettings): SettingsAccess {
  if (s.editable) return "codes";
  return s.session_status === "live" || s.session_status === "paused" ? "toggles" : "closed";
}

// ---- who closed ("Ai đã chốt") --------------------------------------------------------------

export const CLOSERS_LIMIT = 200;
export const CLOSERS_RETENTION_NOTE =
  "Tên và liên kết tự xóa sau 90 ngày; chỉ chủ shop và đội xem được";
export const HIDDEN_NAME = "Ẩn danh";

const nullable = (v: unknown, read: (x: unknown) => string): string | null =>
  v === null || v === undefined ? null : read(v);
// Only http(s) links reach an href: anything else (javascript:, data:) is a malformed answer.
const link = (v: unknown): string | null =>
  nullable(v, (x) => {
    const s = str(x);
    if (!/^https?:\/\//i.test(s)) throw bad();
    return s;
  });

function parseCloser(v: unknown): OrderCloser {
  const o = obj(v);
  return {
    id: str(o.id),
    platform: str(o.platform),
    author_id: nullable(o.author_id, str),
    author_name: nullable(o.author_name, str),
    author_hidden: bool(o.author_hidden),
    code: str(o.code),
    product_name: str(o.product_name),
    quantity: count(o.quantity),
    closed_at: time(o.closed_at),
    comment_url: link(o.comment_url),
    comment_text: nullable(o.comment_text, str),
    video_offset_seconds: videoOffset(o.video_offset_seconds),
    profile_url: link(o.profile_url),
  };
}

// Purely a convenience next to the row: an unusable value hides the time, it never fails the whole list.
function videoOffset(v: unknown): number | null {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null;
}

// "0:24", "12:05" or "1:02:05": the same shape Facebook shows on the replay.
export function videoClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function parseClosers(raw: unknown): OrderClosers {
  const o = obj(raw);
  const s = obj(o.summary);
  const rate = s.hidden_rate;
  if (typeof rate !== "number" || !(rate >= 0 && rate <= 1)) throw bad();
  return {
    closers: arr(o.closers).map(parseCloser),
    summary: {
      closings: count(s.closings),
      hidden: count(s.hidden),
      distinct_people: count(s.distinct_people),
      quantity_total: count(s.quantity_total),
      hidden_rate: rate,
    },
    truncated: bool(o.truncated),
    retention_days: count(o.retention_days),
  };
}

export const closerName = (c: OrderCloser): string =>
  c.author_hidden || !c.author_name ? HIDDEN_NAME : c.author_name;

// A hidden row has no author id, so there is no person to erase on its own.
export const canEraseCloser = (c: OrderCloser): boolean => !c.author_hidden && Boolean(c.author_id);

export const hiddenRateText = (rate: number): string => `${Math.round(rate * 100)}% ẩn danh`;

// Facebook hides some commenters, and a hidden commenter has no id to tell two comments apart, so while any row is hidden
// the number of people is only a lower bound (or unknown when every row is hidden): never "0 người".
export const peopleText = (s: OrderClosers["summary"]): string => {
  if (s.hidden_rate <= 0) return `${s.distinct_people} người`;
  return s.distinct_people > 0 ? `${s.distinct_people}+ người` : "chưa rõ số người";
};

export const closersSummaryText = (s: OrderClosers["summary"]): string =>
  `${s.closings} dòng · ${peopleText(s)} · ${s.quantity_total} sản phẩm · ${hiddenRateText(s.hidden_rate)}`;

// One row per person per product (the newest quantity), and one row per comment for a hidden commenter, so the
// rows here can be fewer than the comments counted above.
export const CLOSERS_ROWS_NOTE =
  "Mỗi người một dòng cho mỗi sản phẩm (lấy số lượng mới nhất). Facebook ẩn người bình luận nên mỗi bình luận ẩn danh là một dòng.";

// Facebook cannot open one live comment directly; on the replay its comments are listed with this video time.
export const CLOSERS_VIDEO_TIME_NOTE =
  "Facebook không mở thẳng tới từng bình luận của video live. Trên bản xem lại, tìm bình luận theo mốc “Trong video”.";

export const closersTruncatedText = (n: number) => `Chỉ hiện ${n} người gần nhất`;

// Erasing is owner/admin on the server (403 otherwise); the UI shows it to no other role.
export const canEraseClosers = (role: string | undefined): boolean =>
  role === "owner" || role === "admin";

// ---- read state ----------------------------------------------------------------------------

type ErrLike = { status?: number; code?: string };
export type ErrorKind = "disabled" | "not_found" | "expired" | "forbidden" | "unavailable";

export function classifyError(error: unknown): ErrorKind {
  const e = (error ?? {}) as ErrLike;
  if (e.code === "ORDER_TRACKING_DISABLED") return "disabled";
  if (e.code === "ORDER_TRACKING_EXPIRED" || e.status === 410) return "expired";
  if (e.status === 401 || e.status === 403) return "forbidden";
  if (e.status === 404) return "not_found";
  return "unavailable"; // 5xx, network, bad shape: an outage, not a fact
}

// Nothing more will come from asking again: polling stops.
export const isFinal = (kind: ErrorKind) => kind !== "unavailable";

export type ViewStatus = "loading" | "ready" | "stale" | ErrorKind;
export interface TrackingView {
  key: string;
  status: ViewStatus;
  data: OrderTracking | null;
}

export const initialView = (key: string): TrackingView => ({ key, status: "loading", data: null });
export const viewFor = (v: TrackingView, key: string) => (v.key === key ? v : initialView(key));

// An older snapshot (lower watermark) never replaces a newer one, and does not clear an outage
// warning either: the view stays as it is until an acceptable snapshot arrives.
export function applySuccess(v: TrackingView, data: OrderTracking): TrackingView {
  if (v.data && data.watermark < v.data.watermark) return v;
  return { key: v.key, status: "ready", data };
}

// ---- polling -------------------------------------------------------------------------------

export const POLL_MS = 8_000;

// Visibility-driven polling, free of React so the sequences are unit tested.
// Hidden: no load at all (not even the first); hiding drops the timer AND the request in flight;
// becoming visible loads at once. Without `poll` it only loads until there is data.
export function createTrackingPoller(deps: {
  poll: boolean;
  isVisible: () => boolean;
  hasData: () => boolean;
  load: () => void;
  abort: () => void;
  every: (fn: () => void, ms: number) => () => void;
}) {
  let cancel: (() => void) | null = null;
  const halt = () => {
    cancel?.();
    cancel = null;
  };
  const resume = () => {
    if (!deps.poll && deps.hasData()) return;
    deps.load();
    if (deps.poll && !cancel) cancel = deps.every(deps.load, POLL_MS);
  };
  return {
    start() {
      if (deps.isVisible()) resume();
    },
    visibilityChanged() {
      if (deps.isVisible()) return resume();
      halt();
      deps.abort();
    },
    stop() {
      halt();
      deps.abort();
    },
  };
}

// ---- settings request ordering -------------------------------------------------------------

// Every settings GET/PUT takes a ticket; only the newest ticket's answer is adopted. A PUT that
// lost to a newer GET asks for one more GET, because that GET may have read the server before
// the PUT landed.
// Tickets carry the tenant|session they were issued for: an answer (or a refetch it would
// trigger) for another session than the one on screen is always dropped.
export interface SettingsTicket {
  n: number;
  key: string;
}
export function createSequencer() {
  let last = 0;
  return {
    next: (key: string): SettingsTicket => ({ n: ++last, key }),
    isLatest: (t: SettingsTicket, currentKey: string) => t.n === last && t.key === currentKey,
  };
}

// What to do with a successful PUT answer.
export function afterPut(
  seq: ReturnType<typeof createSequencer>,
  t: SettingsTicket,
  currentKey: string,
): "adopt" | "refetch" | "drop" {
  if (t.key !== currentKey) return "drop"; // the user moved to another session
  return seq.isLatest(t, currentKey) ? "adopt" : "refetch";
}

// "off": nothing more can change (final error, or late-comment window over).
// "poll": live, or ended < 24 h ago (draining: late comments still count).
// "once": a single read (an ended report) until the answer says draining.
export function pollMode(poll: boolean, view: TrackingView): "off" | "once" | "poll" {
  const s = view.status;
  if (s !== "loading" && s !== "ready" && s !== "stale" && isFinal(s)) return "off";
  const coverage = view.data?.coverage.state;
  if (coverage === "complete") return "off";
  return poll || coverage === "draining" ? "poll" : "once";
}

// An outage keeps the last numbers of THIS session marked stale; without them it is an error
// state (never zeros). Final errors drop the numbers.
export function applyError(v: TrackingView, error: unknown): TrackingView {
  const kind = classifyError(error);
  if (kind === "unavailable" && v.data) return { ...v, status: "stale" };
  return { key: v.key, status: kind, data: null };
}
