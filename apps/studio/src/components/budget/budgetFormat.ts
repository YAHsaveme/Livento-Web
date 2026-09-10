import type { BudgetAction } from "../../types";

export function formatUSD(value: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "0,00 US$";
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateRange(start: string, end: string) {
  const formatter = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return `${formatter.format(new Date(start))} - ${formatter.format(new Date(end))}`;
}

export function budgetActionLabel(action: BudgetAction) {
  if (action === "lock") return "Đã khóa tạo nội dung AI";
  if (action === "downgrade") return "Đang hạ cấp đầu ra";
  return "Cho phép hoạt động";
}

export function budgetActionTone(action: BudgetAction): "good" | "warn" | "danger" {
  if (action === "lock") return "danger";
  if (action === "downgrade") return "warn";
  return "good";
}

export function clampPercent(value: number) {
  return Math.max(0, Math.min(100, value));
}
