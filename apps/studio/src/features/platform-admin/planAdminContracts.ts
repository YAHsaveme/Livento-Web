import { isAdminTimestamp } from "./contracts.ts";

// Contract: platform-admin-plans-wallet.openapi.yaml, /platform-admin/plans (list, create) and /plans/{code} (patch).
export interface AdminPlan {
  code: string;
  name: string;
  description: string;
  amount_vnd: number;
  original_amount_vnd: number;
  product_kind: string;
  billing_period_unit: string;
  validity_days: number;
  live_minutes: number;
  photo_units: number;
  video_units: number;
  is_active: boolean;
  is_featured: boolean;
  checkout_enabled: boolean;
  sort_order: number;
  /** Version token: send it back as expected_updated_at. Kept exactly as the server wrote it. */
  updated_at: string;
}

export const planCodePattern = /^[a-z][a-z0-9_-]{1,49}$/;
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const ints = [
  "amount_vnd",
  "original_amount_vnd",
  "validity_days",
  "live_minutes",
  "photo_units",
  "video_units",
  "sort_order",
] as const;
const strings = ["code", "name", "description", "product_kind", "billing_period_unit"] as const;
const bools = ["is_active", "is_featured", "checkout_enabled"] as const;

export function parsePlan(v: unknown): AdminPlan {
  if (
    !object(v) ||
    !isAdminTimestamp(v.updated_at) ||
    strings.some((k) => typeof v[k] !== "string") ||
    ints.some((k) => !Number.isSafeInteger(v[k])) ||
    bools.some((k) => typeof v[k] !== "boolean")
  )
    throw Error("INVALID_PLAN");
  return Object.fromEntries(
    [...strings, ...ints, ...bools, "updated_at"].map((k) => [k, v[k]]),
  ) as unknown as AdminPlan;
}
export function parsePlanList(v: unknown): AdminPlan[] {
  if (!object(v) || !Array.isArray(v.items)) throw Error("INVALID_PLAN");
  return v.items.map(parsePlan);
}
/** The 409 body carries the plan as it is now. */
export function conflictPlan(body: unknown): AdminPlan | null {
  try {
    return object(body) ? parsePlan(body.current) : null;
  } catch {
    return null;
  }
}

/** Text fields of the edit and create forms; numbers stay strings until validated. */
export interface PlanForm {
  code: string;
  name: string;
  description: string;
  amount_vnd: string;
  validity_days: string;
  live_minutes: string;
  photo_units: string;
  video_units: string;
  copy_entitlements_from: string;
}
export const emptyPlanForm: PlanForm = {
  code: "",
  name: "",
  description: "",
  amount_vnd: "0",
  validity_days: "30",
  live_minutes: "0",
  photo_units: "0",
  video_units: "0",
  copy_entitlements_from: "",
};
export const planToForm = (p: AdminPlan): PlanForm => ({
  code: p.code,
  name: p.name,
  description: p.description,
  amount_vnd: String(p.amount_vnd),
  validity_days: String(p.validity_days),
  live_minutes: String(p.live_minutes),
  photo_units: String(p.photo_units),
  video_units: String(p.video_units),
  copy_entitlements_from: "",
});

const limits = {
  amount_vnd: [0, 1_000_000_000, "Giá"],
  validity_days: [1, 365, "Số ngày hiệu lực"],
  live_minutes: [0, 525_600, "Số phút live"],
  photo_units: [0, 1_000_000, "Số lượt ảnh"],
  video_units: [0, 1_000_000, "Số lượt video"],
} as const;
const wholeNumber = (s: string) => (/^\d{1,10}$/.test(s.trim()) ? Number(s.trim()) : NaN);

/** The first thing wrong with a form, in Vietnamese; "" when it can be sent. */
export function planFormProblem(
  f: PlanForm,
  mode: "create" | "edit",
  editableValidity = true,
): string {
  if (mode === "create" && !planCodePattern.test(f.code))
    return "Mã gói gồm 2 đến 50 ký tự: chữ thường, số, gạch ngang hoặc gạch dưới, bắt đầu bằng chữ cái.";
  const name = f.name.trim();
  if (!name || Array.from(f.name).length > 120) return "Tên gói cần từ 1 đến 120 ký tự.";
  if (Array.from(f.description).length > 500) return "Mô tả tối đa 500 ký tự.";
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    if (key === "validity_days" && !editableValidity) continue;
    const [min, max, label] = limits[key];
    const n = wholeNumber(f[key]);
    if (!Number.isSafeInteger(n) || n < min || n > max)
      return `${label} phải là số nguyên từ ${min.toLocaleString("vi-VN")} đến ${max.toLocaleString("vi-VN")}.`;
  }
  return "";
}

/** The POST body. The plan is created inactive with checkout off; the server decides that. */
export function planCreateBody(f: PlanForm) {
  return {
    code: f.code,
    name: f.name.trim(),
    description: f.description,
    amount_vnd: wholeNumber(f.amount_vnd),
    validity_days: wholeNumber(f.validity_days),
    live_minutes: wholeNumber(f.live_minutes),
    photo_units: wholeNumber(f.photo_units),
    video_units: wholeNumber(f.video_units),
    ...(f.copy_entitlements_from ? { copy_entitlements_from: f.copy_entitlements_from } : {}),
  };
}

/** Only the fields that changed. validity_days is left out for plans whose period is not in days. */
export function planPatchFromForm(plan: AdminPlan, f: PlanForm): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (f.name.trim() !== plan.name) patch.name = f.name.trim();
  if (f.description !== plan.description) patch.description = f.description;
  for (const key of ["amount_vnd", "live_minutes", "photo_units", "video_units"] as const)
    if (wholeNumber(f[key]) !== plan[key]) patch[key] = wholeNumber(f[key]);
  if (plan.billing_period_unit === "day" && wholeNumber(f.validity_days) !== plan.validity_days)
    patch.validity_days = wholeNumber(f.validity_days);
  return patch;
}
export const priceChanged = (patch: Record<string, unknown>) => "amount_vnd" in patch;

export class PlanApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly field: string;
  /** The plan as the server holds it now (409 only). */
  public readonly current: AdminPlan | null;
  constructor(status: number, code = "", field = "", current: AdminPlan | null = null) {
    super("PLAN_REQUEST_FAILED");
    this.status = status;
    this.code = code;
    this.field = field;
    this.current = current;
  }
}
const fieldLabels: Record<string, string> = {
  code: "Mã gói",
  name: "Tên gói",
  description: "Mô tả",
  amount_vnd: "Giá",
  original_amount_vnd: "Giá gốc",
  validity_days: "Số ngày hiệu lực",
  live_minutes: "Số phút live",
  photo_units: "Số lượt ảnh",
  video_units: "Số lượt video",
  checkout_enabled: "Mở bán",
  is_active: "Bật gói",
  eligibility_rank: "Bậc avatar",
  sort_order: "Thứ tự",
  entitlements: "Quyền lợi của gói",
};
export function planErrorText(error: unknown): string {
  if (error instanceof PlanApiError) {
    const field = fieldLabels[error.field] ?? "";
    switch (error.code) {
      case "PLAN_VERSION_CONFLICT":
        return "Gói vừa được người khác sửa, tải lại";
      case "PLAN_CODE_EXISTS":
        return "Mã gói này đã có. Chọn mã khác.";
      case "PLAN_COPY_SOURCE_NOT_FOUND":
        return "Không tìm thấy gói để sao chép quyền lợi.";
      case "PLAN_ENTITLEMENTS_REQUIRED":
        return "Gói chưa có đủ quyền lợi để bật hoặc mở bán. Tạo gói mới bằng cách sao chép quyền lợi từ một gói đang bán.";
      case "PLAN_IN_USE_FIELD_LOCKED":
        return `Gói đã có đơn hoặc người dùng nên không đổi được${field ? `: ${field}` : ""}.`;
      case "PLAN_INVALID":
      case "VALIDATION_ERROR":
        return field
          ? `Thông tin chưa hợp lệ ở mục: ${field}.`
          : "Thông tin gói chưa hợp lệ. Kiểm tra lại các ô đã nhập.";
      case "PLAN_NOT_FOUND":
        return "Không tìm thấy gói này. Tải lại danh sách.";
      case "PLATFORM_ADMIN_RATE_LIMITED":
        return "Thao tác quá nhanh. Chờ một lát rồi thử lại.";
      case "PLATFORM_ADMIN_AUDIT_UNAVAILABLE":
        return "Chưa ghi được nhật ký quản trị nên chưa thực hiện. Thử lại sau.";
    }
    if (error.status === 429) return "Thao tác quá nhanh. Chờ một lát rồi thử lại.";
    if (error.status === 401 || error.status === 403) return "Bạn không có quyền quản lý gói.";
    if (error.status === 404) return "Quản lý gói chưa được bật trên hệ thống.";
  }
  return "Chưa thực hiện được. Kiểm tra kết nối rồi tải lại danh sách gói để xem thay đổi đã lưu chưa.";
}
