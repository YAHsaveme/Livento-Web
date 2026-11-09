import { isAdminTimestamp } from "./contracts.ts";

// Contract: platform-admin-reports.openapi.yaml, GET /platform-admin/audit/rows (newest first).
export const auditOutcomes = [
  "allowed",
  "denied",
  "invalid_request",
  "rate_limited",
  "unavailable",
  "denied_summary",
] as const;
export const auditOutcomeLabels: Record<string, string> = {
  allowed: "Được phép",
  denied: "Bị từ chối",
  invalid_request: "Yêu cầu không hợp lệ",
  rate_limited: "Quá giới hạn",
  unavailable: "Tạm thời lỗi",
  denied_summary: "Tổng hợp lượt từ chối",
};
export interface AuditRow {
  id: string;
  /** Opaque operator id; null for traffic that never authenticated. */
  subject_id: string | null;
  route: string;
  outcome: string;
  event_count: number;
  recorded_at: string;
  window_from: string | null;
  window_to: string | null;
}
export interface AuditRowsPage {
  items: AuditRow[];
  limit: number;
  offset: number;
  has_more: boolean;
  next_offset: number | null;
}
export interface AuditRowsQuery {
  operator: string;
  route: string;
  outcome: string;
  /** Local date inputs (yyyy-mm-dd), Vietnam time. */
  from: string;
  to: string;
  limit: number;
  offset: number;
}

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const timeOrNull = (v: unknown) => (isAdminTimestamp(v) ? v : null);

function parseRow(v: unknown): AuditRow {
  if (
    !object(v) ||
    typeof v.id !== "string" ||
    typeof v.route !== "string" ||
    typeof v.outcome !== "string" ||
    !Number.isSafeInteger(v.event_count) ||
    !isAdminTimestamp(v.recorded_at)
  )
    throw Error("INVALID_AUDIT_ROWS");
  return {
    id: v.id,
    subject_id: typeof v.subject_id === "string" ? v.subject_id : null,
    route: v.route,
    outcome: v.outcome,
    event_count: v.event_count as number,
    recorded_at: v.recorded_at,
    window_from: timeOrNull(v.window_from),
    window_to: timeOrNull(v.window_to),
  };
}
export function parseAuditRows(v: unknown): AuditRowsPage {
  if (
    !object(v) ||
    !Array.isArray(v.items) ||
    !Number.isSafeInteger(v.limit) ||
    !Number.isSafeInteger(v.offset)
  )
    throw Error("INVALID_AUDIT_ROWS");
  return {
    items: v.items.map(parseRow),
    limit: v.limit as number,
    offset: v.offset as number,
    has_more: v.has_more === true,
    next_offset: Number.isSafeInteger(v.next_offset) ? (v.next_offset as number) : null,
  };
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const routeName = /^[a-z][a-z0-9-]{0,63}$/;
/** The first thing wrong with the filters, in Vietnamese; "" when the query can be sent. */
export function auditFilterProblem(q: Pick<AuditRowsQuery, "operator" | "route" | "from" | "to">) {
  if (q.operator && !uuid.test(q.operator.trim())) return "Mã nhân viên phải là một mã UUID.";
  if (q.route && !routeName.test(q.route.trim()))
    return "Khu vực gồm chữ thường, số và gạch ngang, bắt đầu bằng chữ cái (ví dụ: media-orders).";
  if (q.from && q.to && q.to < q.from) return "Ngày kết thúc phải sau hoặc cùng ngày bắt đầu.";
  if (q.from && q.to && Date.parse(q.to) - Date.parse(q.from) > 365 * 86400000)
    return "Khoảng ngày tối đa 366 ngày.";
  return "";
}
const vietnamStart = (day: string) => new Date(`${day}T00:00:00+07:00`);
/** Query string of the API. `to` is the end of the chosen day, never in the future (the API refuses that). */
export function auditRowsQueryString(q: AuditRowsQuery, now = new Date()): string {
  const params = new URLSearchParams({ limit: String(q.limit), offset: String(q.offset) });
  if (q.operator.trim()) params.set("operator", q.operator.trim());
  if (q.route.trim()) params.set("route", q.route.trim());
  if (q.outcome) params.set("outcome", q.outcome);
  if (q.from) params.set("from", vietnamStart(q.from).toISOString());
  if (q.to) {
    const end = new Date(vietnamStart(q.to).getTime() + 86400000);
    params.set("to", (end > now ? now : end).toISOString());
  }
  return params.toString();
}
