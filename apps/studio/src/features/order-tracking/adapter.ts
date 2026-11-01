import type {
  CountMode,
  CoverageState,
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
export const needsCheckTotal = (t: OrderTracking) => t.needs_info_total + t.needs_review_total;

// ---- parsing: a bad shape is an outage, never zeros ----------------------------------------

const bad = () => Object.assign(new Error("bad order tracking response"), { code: "BAD_SHAPE" });
const obj = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw bad();
  return v as Record<string, unknown>;
};
const count = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0) throw bad();
  return v;
};
const str = (v: unknown): string => {
  if (typeof v !== "string") throw bad();
  return v;
};
const optStr = (v: unknown): string | null => (v == null ? null : str(v));
const optCount = (v: unknown) => (v === undefined ? 0 : count(v)); // additive fields
const coverageStates: CoverageState[] = ["not_started", "paused", "live", "draining", "complete"];

export function parseTracking(raw: unknown): OrderTracking {
  const d = obj(raw);
  const mode = d.count_mode;
  if (mode !== "people" && mode !== "comments") throw bad();
  if (!Array.isArray(d.per_code)) throw bad();
  const per_code: OrderCodeRow[] = d.per_code.map((item) => {
    const r = obj(item);
    return {
      code: str(r.code),
      product_name: typeof r.product_name === "string" ? r.product_name : "",
      count: count(mode === "people" ? r.people : r.comments),
      quantity: count(r.quantity),
      needs_info: optCount(r.needs_info),
      needs_review: optCount(r.needs_review),
      accepting: r.accepting !== false,
    };
  });
  const c = obj(d.coverage);
  if (!coverageStates.includes(c.state as CoverageState)) throw bad();
  return {
    enabled: d.enabled === true,
    count_mode: mode,
    primary_count: count(d.primary_count),
    quantity_total: count(d.quantity_total),
    needs_info_total: optCount(d.needs_info_total),
    needs_review_total: optCount(d.needs_review_total),
    per_code,
    coverage: {
      state: c.state as CoverageState,
      tracking_started_at: optStr(c.tracking_started_at),
      last_recorded_at: optStr(c.last_recorded_at),
      expires_at: optStr(c.expires_at),
    },
    watermark: count(d.watermark),
    read_at: str(d.read_at),
  };
}

const product = (v: unknown): OrderSettingsProduct => {
  const r = obj(v);
  return {
    session_product_id: str(r.session_product_id),
    product_id: str(r.product_id),
    product_name: typeof r.product_name === "string" ? r.product_name : "",
  };
};

export function parseSettings(raw: unknown): OrderSettings {
  const d = obj(raw);
  if (!Array.isArray(d.codes) || !Array.isArray(d.products)) throw bad();
  return {
    enabled: d.enabled === true,
    editable: d.editable === true,
    session_status: typeof d.session_status === "string" ? d.session_status : "",
    tracking_started_at: optStr(d.tracking_started_at),
    expires_at: optStr(d.expires_at),
    codes: d.codes.map((v): OrderSettingsCode => ({
      ...product(v),
      code: str(obj(v).code),
      accepting: obj(v).accepting !== false,
    })),
    products: d.products.map(product),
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

const ENDED = new Set(["ending", "ended", "canceled", "failed"]);
export const settingsClosed = (s: OrderSettings) => ENDED.has(s.session_status);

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

// An older snapshot (lower watermark) never replaces a newer one.
export function applySuccess(v: TrackingView, data: OrderTracking): TrackingView {
  if (v.data && data.watermark < v.data.watermark) return { ...v, status: "ready" };
  return { key: v.key, status: "ready", data };
}

// An outage keeps the last numbers of THIS session marked stale; without them it is an error
// state (never zeros). Final errors drop the numbers.
export function applyError(v: TrackingView, error: unknown): TrackingView {
  const kind = classifyError(error);
  if (kind === "unavailable" && v.data) return { ...v, status: "stale" };
  return { key: v.key, status: kind, data: null };
}
