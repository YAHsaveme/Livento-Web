import {
  claimMaxLength,
  claimMinLength,
  fieldTypes,
  maxClaimsPerProduct,
  PRODUCT_IN_USE_MESSAGE,
  PROMO_DATE_HINT,
  hasPromoDate,
  needsPromoDate,
} from "../products/productFields.ts";

// Default OFF: only the exact string "true" turns product intake on (no API call, no UI otherwise).
export function productIntakeFlag(value: unknown = import.meta.env?.VITE_PRODUCT_INTAKE_ENABLED) {
  return value === "true";
}

export const MAX_SOURCE_CHARS = 20000;
export const RISK_FLAGS = [
  "health",
  "certification",
  "guarantee",
  "superlative",
  "discount",
  "time_limited",
] as const;
export const RISK_CONFIRM_SENTENCE =
  "Tôi xác nhận thông tin này đúng sự thật và tôi chịu trách nhiệm khi người dẫn AI nói nó trong live.";
export const NAME_HINT = "Có tên riêng không thấy trong văn bản gốc, hãy kiểm tra.";
// The Runtime thinks the fact describes another product (e.g. a whole price list was pasted): it starts
// unticked. Ticking it confirms this flag for the save; other risk flags still need their checkbox.
export const OTHER_PRODUCT_FLAG = "other_product";
export const OTHER_PRODUCT_LABEL = "Có vẻ là thông tin của sản phẩm khác";
export const OWNER_LABEL = "Bạn tự sửa/thêm";

// The Runtime emits "health"; the API also accepts the older name "health_claim". It is read as an alias
// and always sent as "health".
const FLAG_ALIAS: Record<string, string> = { health_claim: "health" };
export const normalizeFlags = (flags: string[]): string[] => [
  ...new Set(flags.map((f) => FLAG_ALIAS[f] ?? f)),
];

export const RISK_LABEL: Record<(typeof RISK_FLAGS)[number], string> = {
  health: "Tác dụng sức khỏe",
  certification: "Chứng nhận/giấy phép",
  guarantee: "Cam kết/bảo hành/hoàn tiền",
  superlative: "Nói “tốt nhất/số một”",
  discount: "Giảm giá có điều kiện",
  time_limited: "Ưu đãi có thời hạn",
};

export type IntakeOrigin = "extracted" | "edited" | "manual";

export interface ExtractedFact {
  index: number;
  type: string;
  text: string;
  evidence: string;
  flags: string[];
}
export interface ExtractResult {
  facts: ExtractedFact[];
  dropped_count: number;
  // label: Vietnamese reason sent by the newer Runtime (absent on an older one).
  dropped: Array<{ reason: string; count: number; label?: string }>;
  // Do-not-block notes such as policy_period_conflict; `facts` are fact indexes. Absent on an older Runtime.
  warnings: Array<{ code: string; message: string; facts: number[] }>;
}
export interface IntakeRow {
  key: string;
  checked: boolean;
  type: string;
  text: string;
  // The wording the system proposed; "" for a row the owner added by hand.
  original: string;
  originalType: string;
  manual: boolean;
  evidence: string;
  flags: string[];
  confirmed: boolean;
  // The owner confirmed the old wording and then edited the row: the confirmation was withdrawn.
  confirmReset: boolean;
}
export interface CommitFact {
  type: string;
  text: string;
  origin: IntakeOrigin;
  flags: string[];
  confirmed_risk: boolean;
}
export interface CommitResult {
  created: Array<{ id: string; type: string; text: string }>;
  skipped_duplicates: number;
  // Do-not-block notes from the API after the save (absent on an older API).
  warnings?: string[];
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

// Defensive: a malformed row is dropped, never trusted. Types outside the claim list are dropped too.
export function parseExtract(raw: unknown): ExtractResult {
  if (!isRecord(raw) || !Array.isArray(raw.facts)) throw new Error("INTAKE_BAD_RESPONSE");
  const facts: ExtractedFact[] = [];
  raw.facts.forEach((item, position) => {
    if (!isRecord(item)) return;
    const { type, text, evidence, flags, index } = item;
    if (typeof type !== "string" || !fieldTypes.has(type)) return;
    if (typeof text !== "string" || text.trim() === "") return;
    facts.push({
      index: typeof index === "number" ? index : position,
      type,
      text,
      evidence: typeof evidence === "string" ? evidence : "",
      flags: Array.isArray(flags)
        ? normalizeFlags(flags.filter((f): f is string => typeof f === "string"))
        : [],
    });
  });
  const dropped = Array.isArray(raw.dropped)
    ? raw.dropped.flatMap((d) =>
        isRecord(d) && typeof d.reason === "string" && typeof d.count === "number"
          ? [
              {
                reason: d.reason,
                count: d.count,
                ...(typeof d.label === "string" && d.label.trim() ? { label: d.label.trim() } : {}),
              },
            ]
          : [],
      )
    : [];
  const warnings = Array.isArray(raw.warnings)
    ? raw.warnings.flatMap((w) =>
        isRecord(w) && typeof w.code === "string" && typeof w.message === "string" && w.message
          ? [
              {
                code: w.code,
                message: w.message,
                facts: Array.isArray(w.facts)
                  ? w.facts.filter((n): n is number => typeof n === "number")
                  : [],
              },
            ]
          : [],
      )
    : [];
  const count = typeof raw.dropped_count === "number" ? raw.dropped_count : 0;
  return { facts, dropped_count: count, dropped, warnings };
}

export const isRisky = (flags: string[]): boolean =>
  normalizeFlags(flags).some((f) => (RISK_FLAGS as readonly string[]).includes(f));
export const riskFlags = (flags: string[]): Array<(typeof RISK_FLAGS)[number]> =>
  RISK_FLAGS.filter((f) => normalizeFlags(flags).includes(f));
export const hasNameHint = (flags: string[]): boolean => flags.includes("unknown_proper_name");
export const isOtherProduct = (flags: string[]): boolean => flags.includes(OTHER_PRODUCT_FLAG);
// Non-risky facts start ticked; a risky one (or one about another product) starts UNticked until the
// owner reads it.
export function initialRows(facts: ExtractedFact[]): IntakeRow[] {
  return facts.map((fact, i) => ({
    key: `x${fact.index}-${i}`,
    checked: !isRisky(fact.flags) && !isOtherProduct(fact.flags),
    type: fact.type,
    text: fact.text,
    original: fact.text,
    originalType: fact.type,
    manual: false,
    evidence: fact.evidence,
    flags: fact.flags,
    confirmed: false,
    confirmReset: false,
  }));
}

export function manualRow(key: string, type = "feature"): IntakeRow {
  return {
    key,
    checked: true,
    type,
    text: "",
    original: "",
    originalType: type,
    manual: true,
    evidence: "",
    flags: [],
    confirmed: false,
    confirmReset: false,
  };
}

// A confirmation belongs to the exact wording the owner read. Editing the text or the type, or
// unticking the row, withdraws it, so ticking again never silently restores an old confirmation.
export function applyRowChange(row: IntakeRow, change: Partial<IntakeRow>): IntakeRow {
  const next = { ...row, ...change };
  const edited =
    (change.text !== undefined && change.text !== row.text) ||
    (change.type !== undefined && change.type !== row.type);
  const unticked = change.checked === false && row.checked;
  if ((edited || unticked) && change.confirmed === undefined) {
    next.confirmed = false;
    next.confirmReset = edited && row.confirmed ? true : unticked ? false : row.confirmReset;
  } else if (change.confirmed === true) {
    next.confirmReset = false;
  }
  return next;
}
// An owner edit is never blocked, but it carries the label "bạn tự sửa/thêm".
export function rowOrigin(row: IntakeRow): IntakeOrigin {
  if (row.manual) return "manual";
  return row.text.trim() !== row.original.trim() || row.type !== row.originalType
    ? "edited"
    : "extracted";
}

export const ownerTouched = (row: IntakeRow): boolean => rowOrigin(row) !== "extracted";

export interface RowsCheck {
  ok: boolean;
  ticked: number;
  global: string;
  byRow: Record<string, string>;
}

// Room for new claims = max per product minus what the product already has.
export const claimsLeft = (existing: number): number => Math.max(0, maxClaimsPerProduct - existing);

export function validateRows(rows: IntakeRow[], existingClaims: number): RowsCheck {
  const byRow: Record<string, string> = {};
  const ticked = rows.filter((r) => r.checked);
  for (const row of ticked) {
    const length = row.text.trim().length;
    if (!fieldTypes.has(row.type)) byRow[row.key] = "Hãy chọn loại thông tin.";
    else if (length < claimMinLength)
      byRow[row.key] = `Cần ít nhất ${claimMinLength} ký tự (hiện ${length}).`;
    else if (length > claimMaxLength)
      byRow[row.key] = `Tối đa ${claimMaxLength} ký tự (hiện ${length}). Hãy tách thành hai ý.`;
    else if (needsPromoDate(row.type, row.flags) && !hasPromoDate(row.text))
      byRow[row.key] = `${PROMO_DATE_HINT}.`;
    else if (isRisky(row.flags) && !row.confirmed)
      byRow[row.key] = "Ý này cần bạn xác nhận riêng trước khi lưu.";
  }
  let global = "";
  if (ticked.length === 0) global = "Hãy tick ít nhất một ý để lưu.";
  else if (ticked.length > claimsLeft(existingClaims))
    global = `Sản phẩm đã có ${existingClaims} ý, chỉ thêm được tối đa ${claimsLeft(existingClaims)} ý nữa (giới hạn ${maxClaimsPerProduct}). Hãy bỏ bớt ý đã tick.`;
  return {
    ok: global === "" && Object.keys(byRow).length === 0,
    ticked: ticked.length,
    global,
    byRow,
  };
}

export function buildCommitBody(rows: IntakeRow[]): { facts: CommitFact[] } {
  return {
    facts: rows
      .filter((r) => r.checked)
      .map((r) => ({
        type: r.type,
        text: r.text.trim(),
        origin: rowOrigin(r),
        flags: normalizeFlags(r.flags),
        confirmed_risk: isOtherProduct(r.flags) || (isRisky(r.flags) && r.confirmed),
      })),
  };
}

// The API may identify submitted facts by index. Without indexes the warning covers the request.
export function confirmCommitRisk(facts: CommitFact[], error: unknown): CommitFact[] {
  const indexes = riskIndexes(error).filter((index) => index >= 0 && index < facts.length);
  return facts.map((fact, index) =>
    indexes.length === 0 || indexes.includes(index) ? { ...fact, confirmed_risk: true } : fact,
  );
}

// 409 CLAIM_RISK_CONFIRMATION_REQUIRED: the server lists the risky phrases in its message. The owner
// reads it; on yes the same request goes again with confirmed_risk. Any other error passes through.
export async function withRiskConfirmation<T>(
  send: (confirmed: boolean, error?: unknown) => Promise<T>,
  ask: (message: string) => boolean = (message) => window.confirm(message),
): Promise<{ value: T; confirmed: boolean }> {
  try {
    return { value: await send(false), confirmed: false };
  } catch (error) {
    const e = (isRecord(error) || error instanceof Error ? error : {}) as ErrorLike;
    if (e.code !== "CLAIM_RISK_CONFIRMATION_REQUIRED") throw error;
    const text = error instanceof Error && error.message ? error.message : "";
    const question = "Bạn chắc chắn thông tin này đúng sự thật và vẫn muốn lưu?";
    if (!ask(text ? `${text}\n\n${question}` : question)) throw error;
    return { value: await send(true, error), confirmed: true };
  }
}

// A confirmation given when creating the claim also covers approving that same line.
export async function createAndApproveClaim<T>(
  create: (confirmed: boolean) => Promise<T>,
  approve: (claim: T, confirmed: boolean) => Promise<unknown>,
  ask?: (message: string) => boolean,
) {
  const { value, confirmed } = await withRiskConfirmation(create, ask);
  if (confirmed) await approve(value, true);
  else await withRiskConfirmation((ok) => approve(value, ok), ask);
}

// 400 CLAIM_TEXT_NOT_ALLOWED: the server's own reason, shown next to the field ("" otherwise).
export function claimTextRejection(error: unknown): string {
  const e = (isRecord(error) || error instanceof Error ? error : {}) as ErrorLike;
  return e.code === "CLAIM_TEXT_NOT_ALLOWED" && error instanceof Error ? error.message : "";
}

// Append committed statements to the typed lines of the editor (never replace what is being typed).
export function mergeCommitted(
  values: Record<string, string>,
  created: Array<{ type: string; text: string }>,
): Record<string, string> {
  const next = { ...values };
  for (const { type, text } of created) {
    const lines = (next[type] || "").split(/\r?\n/).map((l) => l.trim());
    if (!lines.includes(text.trim()))
      next[type] = [...lines.filter(Boolean), text.trim()].join("\n");
  }
  return next;
}

const DROP_TEXT: Record<string, string> = {
  evidence_not_in_source: "không có trong văn bản gốc",
  number_not_in_source: "có số hoặc giá không có trong văn bản gốc",
  name_not_in_source: "có tên riêng không có trong văn bản gốc",
  duplicate: "trùng ý khác",
  too_short: "quá ngắn",
  too_long: "quá dài",
  unknown_type: "không rõ loại thông tin",
  malformed: "không đọc được",
  over_cap: "vượt giới hạn số ý",
};
export const dropReasonText = (reason: string): string => DROP_TEXT[reason] || "không đạt kiểm tra";

export function droppedSummary(result: ExtractResult): string {
  if (result.dropped_count <= 0) return "";
  const parts = result.dropped.map(
    (d) => `${d.count} ý bị loại vì ${d.label || dropReasonText(d.reason)}`,
  );
  return parts.length
    ? `${parts.join("; ")}.`
    : `${result.dropped_count} ý bị loại vì không đạt kiểm tra.`;
}

type ErrorLike = {
  code?: string;
  status?: number;
  data?: unknown;
  details?: unknown;
  retryAfterS?: number;
};

// Where the API puts the number: the Retry-After header (read by the transport), the envelope's
// error.retry_after_s, or the error body data. First one found wins.
export function retryMinutes(error: ErrorLike): number | null {
  const candidates = [
    error.retryAfterS,
    isRecord(error.details) ? error.details.retry_after_s : undefined,
    isRecord(error.data) ? error.data.retry_after_s : undefined,
  ];
  const seconds = candidates.find((n): n is number => typeof n === "number" && n > 0);
  return seconds === undefined ? null : Math.max(1, Math.ceil(seconds / 60));
}

// INTAKE_RISK_NOT_CONFIRMED carries the rows that lack a confirmation in error.indexes.
export function riskIndexes(error: unknown): number[] {
  const e = isRecord(error) ? error : {};
  const from = [
    isRecord(e.details) ? e.details.indexes : undefined,
    isRecord(e.data) ? e.data.indexes : undefined,
  ];
  const list = from.find(Array.isArray);
  return Array.isArray(list) ? list.filter((n): n is number => Number.isInteger(n)) : [];
}
export function intakeErrorMessage(error: unknown): string {
  const e = (isRecord(error) || error instanceof Error ? error : {}) as ErrorLike;
  switch (e.code) {
    case "CLAIM_TEXT_NOT_ALLOWED":
    case "CLAIM_RISK_CONFIRMATION_REQUIRED":
      return error instanceof Error && error.message ? error.message : "Chưa lưu được ý này.";
    case "INTAKE_INVALID":
      return "Văn bản chưa hợp lệ. Hãy dán lại phần mô tả sản phẩm.";
    case "INTAKE_TOO_LARGE":
      return `Văn bản dài quá. Hãy dán ngắn hơn ${MAX_SOURCE_CHARS.toLocaleString("vi-VN")} ký tự.`;
    case "INTAKE_RATE_LIMITED": {
      const minutes = retryMinutes(e);
      return minutes
        ? `Bạn đã tách quá nhiều lần. Hãy thử lại sau khoảng ${minutes} phút.`
        : "Bạn đã tách quá nhiều lần. Hãy thử lại sau ít phút.";
    }
    case "INTAKE_LLM_FAILED":
      return "AI chưa tách được, thử lại sau.";
    case "INTAKE_UNAVAILABLE":
      return "Tính năng tách thông tin tạm thời chưa dùng được. Hãy thử lại sau.";
    case "INTAKE_RISK_NOT_CONFIRMED": {
      const n = riskIndexes(e).length;
      return n > 0
        ? `Còn ${n} ý rủi ro chưa được bạn xác nhận. Hãy tick xác nhận cho từng ý đó.`
        : "Còn ý rủi ro chưa được bạn xác nhận. Hãy tick xác nhận cho từng ý đó.";
    }
    case "INTAKE_BUSY":
      return "AI đang bận, thử lại sau ít phút.";
    case "PRODUCT_IN_USE":
      return PRODUCT_IN_USE_MESSAGE;
    case "INTAKE_TOO_MANY_CLAIMS":
      return `Sản phẩm đã đủ ${maxClaimsPerProduct} ý. Hãy bỏ bớt ý cũ hoặc ý đã tick.`;
  }
  if (e.status === 404) return "Tính năng tách thông tin chưa bật cho không gian làm việc này.";
  if (e.status === 429) return "Bạn đã tách quá nhiều lần. Hãy thử lại sau ít phút.";
  if (e.status === 503 || e.code === "NETWORK_ERROR")
    return "Chưa kết nối được máy chủ. Hãy thử lại sau.";
  return "Chưa thực hiện được. Hãy thử lại.";
}
