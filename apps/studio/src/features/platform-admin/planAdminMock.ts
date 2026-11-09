import type { PlansApi } from "./planAdminApi.ts";
import { PlanApiError, type AdminPlan } from "./planAdminContracts.ts";

// Preview and test double: ten plans in memory with the version check the server makes.
const plan = (
  code: string,
  name: string,
  amount: number,
  over: Partial<AdminPlan> = {},
): AdminPlan => ({
  code,
  name,
  description: "",
  amount_vnd: amount,
  original_amount_vnd: amount,
  product_kind: "plan",
  billing_period_unit: "day",
  validity_days: 30,
  live_minutes: 0,
  photo_units: 0,
  video_units: 0,
  is_active: true,
  is_featured: false,
  checkout_enabled: true,
  sort_order: 0,
  updated_at: "2026-11-09T02:00:00Z",
  ...over,
});
export const mockPlans = (): AdminPlan[] => [
  plan("free", "Miễn phí", 0, { checkout_enabled: false, live_minutes: 5, sort_order: 1 }),
  plan("starter", "Khởi đầu", 199000, { live_minutes: 120, photo_units: 10, sort_order: 2 }),
  plan("pro", "Chuyên nghiệp", 399000, {
    live_minutes: 300,
    photo_units: 30,
    video_units: 3,
    sort_order: 3,
  }),
  plan("old", "Gói cũ", 99000, { is_active: false, checkout_enabled: false, sort_order: 4 }),
];

export function createMockPlansApi(): PlansApi {
  let plans = mockPlans();
  let tick = 0;
  return {
    list: async () => plans,
    async create(form) {
      if (plans.some((p) => p.code === form.code))
        throw new PlanApiError(409, "PLAN_CODE_EXISTS", "code");
      const created = plan(form.code, form.name, Number(form.amount_vnd), {
        description: form.description,
        validity_days: Number(form.validity_days),
        live_minutes: Number(form.live_minutes),
        photo_units: Number(form.photo_units),
        video_units: Number(form.video_units),
        is_active: false,
        checkout_enabled: false,
        sort_order: plans.length + 1,
      });
      plans = [...plans, created];
      return created;
    },
    async update(current, patch) {
      const found = plans.find((p) => p.code === current.code);
      if (!found) throw new PlanApiError(404, "PLAN_NOT_FOUND");
      if (found.updated_at !== current.updated_at)
        throw new PlanApiError(409, "PLAN_VERSION_CONFLICT", "", found);
      tick += 1;
      const next = {
        ...found,
        ...patch,
        updated_at: `2026-11-09T02:00:${String(tick % 60).padStart(2, "0")}Z`,
      } as AdminPlan;
      if (next.is_active === false) next.checkout_enabled = false;
      plans = plans.map((p) => (p.code === next.code ? next : p));
      return next;
    },
  };
}
