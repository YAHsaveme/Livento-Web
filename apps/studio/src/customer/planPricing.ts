import type { ServicePlan } from "./types";

// How the pricing page reads a ServicePlan. The API gives one total per kind (live_minutes, photo_units,
// video_units) and does not say which part is a gift, so the gift part is a fixed table by plan code. A code that
// is not in the table simply has no gift line: its totals are shown as they are, never guessed.

export type PlanGroup = "combo" | "live" | "photo" | "video";

export interface PlanLine {
  text: string;
  gift: boolean;
}

export interface PlanView {
  plan: ServicePlan;
  group: PlanGroup;
  badge: string;
  featured: boolean;
  lines: PlanLine[];
}

type Gift = { photo?: number; video?: number };

const gifts: Record<string, Gift> = {
  img20: { photo: 2 },
  img50: { photo: 5 },
  vid3: { photo: 5 },
  vid5: { video: 1 },
  live30: { photo: 10 },
  live55: { photo: 20 },
};

// Only Combo Shop carries a badge until there is sales data; the API badge wins when it sends one.
const suggested = "combo-shop";
const suggestedBadge = "Gợi ý cho shop nhỏ";

export const planGroups: { id: PlanGroup; title: string; note?: string }[] = [
  { id: "combo", title: "Đủ bộ cho shop" },
  { id: "live", title: "AI livestream", note: "Mỗi lần live tối đa 30 phút." },
  { id: "photo", title: "Ảnh sản phẩm" },
  { id: "video", title: "Video quảng cáo", note: "Video 15 giây, khổ dọc." },
];

const count = (n: number) => new Intl.NumberFormat("vi-VN").format(n);

/** Live minutes of a plan; `live_credit_minutes` is the API's deprecated name for the same number. */
export function planLiveMinutes(plan: Partial<ServicePlan>): number {
  return plan.live_minutes ?? plan.live_credit_minutes ?? 0;
}

export function planUnits(plan: Partial<ServicePlan>) {
  return {
    live: planLiveMinutes(plan),
    photo: plan.photo_units ?? 0,
    video: plan.video_units ?? 0,
  };
}

/** A sellable plan carries at least one of the three wallets. */
export function isPricedPlan(plan: ServicePlan): boolean {
  const { live, photo, video } = planUnits(plan);
  return plan.checkout_enabled && live + photo + video > 0;
}

export function planGroup(plan: ServicePlan): PlanGroup {
  const { live, video } = planUnits(plan);
  if (live > 0 && video > 0) return "combo";
  if (live > 0) return "live";
  if (video > 0) return "video";
  return "photo";
}

export function planLines(plan: ServicePlan): PlanLine[] {
  const { live, photo, video } = planUnits(plan);
  const gift = gifts[plan.code] ?? {};
  // A gift larger than the total would be a stale table: ignore it rather than show a negative main line.
  const giftPhoto = gift.photo && gift.photo <= photo ? gift.photo : 0;
  const giftVideo = gift.video && gift.video <= video ? gift.video : 0;
  const lines: PlanLine[] = [];
  if (live > 0) lines.push({ text: `${count(live)} phút AI live`, gift: false });
  if (photo - giftPhoto > 0) lines.push({ text: `${count(photo - giftPhoto)} ảnh`, gift: false });
  if (video - giftVideo > 0) lines.push({ text: `${count(video - giftVideo)} video`, gift: false });
  if (giftPhoto) lines.push({ text: `Tặng ${count(giftPhoto)} ảnh`, gift: true });
  if (giftVideo) lines.push({ text: `Tặng ${count(giftVideo)} video`, gift: true });
  return lines;
}

/** The same lines as one sentence, for checkout and the payment result. */
export function planSummaryText(plan: ServicePlan): string {
  return planLines(plan)
    .map((line) => line.text)
    .join(", ");
}

/** Plans split into the four blocks, each cheapest first. Empty blocks are left out. */
export function groupPlans(
  plans: ServicePlan[],
): { id: PlanGroup; title: string; note?: string; items: PlanView[] }[] {
  const views: PlanView[] = plans.filter(isPricedPlan).map((plan) => ({
    plan,
    group: planGroup(plan),
    badge: plan.badge?.trim() || (plan.code === suggested ? suggestedBadge : ""),
    featured: plan.code === suggested || plan.featured,
    lines: planLines(plan),
  }));
  return planGroups
    .map((group) => ({
      ...group,
      items: views
        .filter((view) => view.group === group.id)
        .sort((a, b) => a.plan.amount_vnd - b.plan.amount_vnd),
    }))
    .filter((group) => group.items.length > 0);
}

/** "30 ngày" when every plan has the same validity in whole days; null otherwise (then nothing is claimed). */
export function commonValidityDays(plans: ServicePlan[]): number | null {
  const days = new Set(
    plans.map((plan) =>
      (plan.credit_validity_seconds ?? 0) > 0 ? plan.credit_validity_seconds! / 86_400 : 0,
    ),
  );
  const [only] = [...days];
  return days.size === 1 && only !== undefined && only > 0 && Number.isInteger(only) ? only : null;
}

/** The lowest price of a block, for the "từ …đ" under each entrance. */
export function fromPrice(items: PlanView[]): number {
  return Math.min(...items.map((view) => view.plan.amount_vnd));
}
