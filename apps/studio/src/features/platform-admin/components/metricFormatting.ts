export type AdminUIAvailability =
  "available" | "loading" | "forbidden" | "unknown" | "unsupported" | "unavailable";
export interface TrendPoint {
  label: string;
  value: number | null;
}

export function metricStateLabel(availability: AdminUIAvailability): string {
  return (
    {
      available: "Đã đo",
      loading: "Đang tải…",
      forbidden: "Không có quyền xem",
      unknown: "Chưa có dữ liệu",
      unsupported: "Chưa có dữ liệu",
      unavailable: "Tạm thời không khả dụng",
    } as const
  )[availability];
}
export function formatAdminMetric(
  availability: AdminUIAvailability,
  value: number | null,
  maximumFractionDigits = 2,
): string {
  if (availability !== "available") {
    if (value !== null) throw new Error("INVALID_METRIC_STATE");
    return metricStateLabel(availability);
  }
  if (value === null || !Number.isFinite(value)) throw new Error("INVALID_METRIC_STATE");
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits }).format(value);
}
export function vnd(value: number): string {
  if (!Number.isFinite(value) || value < 0) throw new Error("INVALID_VND");
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}
export function buildTrendSegments(points: TrendPoint[]): { label: string; value: number }[][] {
  const segments: { label: string; value: number }[][] = [];
  let current: { label: string; value: number }[] = [];
  for (const point of points) {
    if (point.value === null) {
      if (current.length) segments.push(current);
      current = [];
      continue;
    }
    if (!Number.isFinite(point.value)) throw new Error("INVALID_TREND_POINT");
    current.push({ label: point.label, value: point.value });
  }
  if (current.length) segments.push(current);
  return segments;
}
export interface IndexedTrendPoint {
  index: number;
  label: string;
  value: number;
}
export function buildIndexedTrendSegments(points: TrendPoint[]): IndexedTrendPoint[][] {
  const segments: IndexedTrendPoint[][] = [];
  let current: IndexedTrendPoint[] = [];
  points.forEach((point, index) => {
    if (point.value === null) {
      if (current.length) segments.push(current);
      current = [];
      return;
    }
    if (!Number.isFinite(point.value)) throw new Error("INVALID_TREND_POINT");
    current.push({ index, label: point.label, value: point.value });
  });
  if (current.length) segments.push(current);
  return segments;
}
