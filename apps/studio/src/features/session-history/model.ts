export interface HistoryItem {
  id: string;
  title: string;
  status: string;
  page_name: string | null;
  started_at: string | null;
  ended_at: string | null;
  scheduled_start_at: string;
  duration_ms: number | null;
  went_live: boolean;
  end_reason: string;
  end_reason_label: string;
  next_step?: string;
  credit_used_ms: number | null;
  display_at?: string;
  time_kind?: string;
}
export interface HistorySummary {
  sessions: number;
  finished_sessions: number;
  normal_end_sessions: number;
  normal_end_rate: number | null;
  live_duration_ms: number | null;
  duration_unknown_sessions: number;
  credit_used_ms: number | null;
  credit_unknown_sessions: number;
  not_measured: string[];
}
export interface HistoryResult {
  items: HistoryItem[] | null;
  next_cursor?: string;
  summary: HistorySummary | null;
  from: string;
  to: string;
}
export interface HistoryFilters {
  from: string;
  to: string;
  status: string;
}
export const historyStatuses = ["", "ended", "failed", "canceled", "live"] as const;
export function vietnamDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (name: string) => parts.find((part) => part.type === name)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export function defaultHistoryFilters(): HistoryFilters {
  const today = vietnamDate();
  return {
    from: vietnamDate(new Date(Date.parse(today + "T00:00:00+07:00") - 29 * 86400000)),
    to: today,
    status: "",
  };
}
function dayStart(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new Error("Chọn ngày bắt đầu và ngày kết thúc hợp lệ.");
  const date = new Date(value + "T00:00:00+07:00");
  if (!Number.isFinite(date.getTime()) || vietnamDate(date) !== value)
    throw new Error("Ngày đã chọn không hợp lệ.");
  return date.getTime();
}
export function historyQuery(filters: HistoryFilters, cursor = ""): string {
  const from = dayStart(filters.from),
    to = dayStart(filters.to) + 86400000;
  if (to <= from || to - from > 366 * 86400000)
    throw new Error("Chọn khoảng ngày liên tiếp, tối đa 366 ngày.");
  if (!historyStatuses.some((status) => status === filters.status))
    throw new Error("Trạng thái lọc không hợp lệ.");
  const query = new URLSearchParams({
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
    limit: "20",
  });
  if (filters.status) query.set("status", filters.status);
  if (cursor) query.set("cursor", cursor);
  return query.toString();
}
export function minutesText(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? `${(value / 60000).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} phút`
    : "Chưa có dữ liệu";
}
export function historyTime(value: string | null | undefined): string {
  if (!value || !Number.isFinite(Date.parse(value))) return "Chưa có dữ liệu";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}
export function normalRate(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1
    ? `${(value * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`
    : "Chưa có dữ liệu";
}
export type SessionTimeKind = "created" | "scheduled" | "started" | "ended" | "failed" | "canceled";
export const timeKindLabels: Record<SessionTimeKind, string> = {
  created: "Tạo lúc",
  scheduled: "Dự kiến",
  started: "Bắt đầu",
  ended: "Kết thúc",
  failed: "Không thể bắt đầu",
  canceled: "Đã hủy",
};
/** The clock a session shows when the API does not say: only real moments, never the placeholder planned start. */
export function fallbackTimeKind(status: string, startedAt?: string | null): SessionTimeKind {
  const terminal = ["ended", "failed", "canceled"].includes(status);
  if (terminal)
    return startedAt || status === "ended" ? "ended" : (status as "failed" | "canceled");
  if (startedAt) return "started";
  return status === "scheduled" ? "scheduled" : "created";
}
/** Label and moment for one session. `at` is empty when no trustworthy time exists. */
export function sessionTime(input: {
  status: string;
  time_kind?: string | null;
  display_at?: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  created_at?: string | null;
  scheduled_start_at?: string | null;
}): { kind: SessionTimeKind; label: string; at: string } {
  const apiKind = input.time_kind && input.time_kind in timeKindLabels;
  const kind = apiKind
    ? (input.time_kind as SessionTimeKind)
    : fallbackTimeKind(input.status, input.started_at);
  const ready = ["preparing", "ready"].includes(input.status) && kind === "created";
  const at =
    (apiKind && input.display_at) ||
    (kind === "ended" || kind === "failed" || kind === "canceled"
      ? (input.ended_at ??
        (kind === "ended" ? (input.started_at ?? input.created_at) : input.created_at))
      : kind === "started"
        ? input.started_at
        : kind === "scheduled"
          ? input.scheduled_start_at
          : input.created_at) ||
    "";
  return { kind, label: ready ? "Chuẩn bị từ" : timeKindLabels[kind], at };
}
