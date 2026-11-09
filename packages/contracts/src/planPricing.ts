/** The fields of a customer-API plan the pricing blocks read; Studio's PricingPlan and the site's parsed plan both satisfy it. */
export interface PricingPlan {
  code: string;
  name: string;
  amount_vnd: number;
  badge?: string;
  featured?: boolean;
  checkout_enabled?: boolean;
  credit_validity_seconds?: number | null;
  live_minutes?: number;
  live_credit_minutes?: number;
  photo_units?: number;
  video_units?: number;
}

// How the pricing page reads a customer-API plan. The API gives one total per kind (live_minutes, photo_units,
// video_units) and does not say which part is a gift, so the gift part is a fixed table by plan code. A code that
// is not in the table simply has no gift line: its totals are shown as they are, never guessed.

export type PlanGroup = "combo" | "live" | "photo" | "video";

export interface PlanLine {
  text: string;
  gift: boolean;
}

export interface PlanView<P extends PricingPlan = PricingPlan> {
  plan: P;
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
  live55: { photo: 10, video: 1 },
};

// What the same plan costs bought one by one (rounded to thousands), by plan code. Shown struck through next to the
// plan price only when it is higher; a code that is not here, or whose value is not higher, shows nothing.
const retailValue: Record<string, number> = {
  img20: 110_000,
  img50: 275_000,
  vid3: 172_000,
  vid5: 294_000,
  live30: 279_000,
  live55: 518_000,
  "combo-shop": 617_000,
  "combo-pro": 1_259_000,
};

/** The retail value to strike through, or null when there is none or it is not above the plan price. */
export function planRetailPrice(plan: Pick<PricingPlan, "code" | "amount_vnd">): number | null {
  const value = retailValue[plan.code];
  return value !== undefined && value > plan.amount_vnd ? value : null;
}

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
export function planLiveMinutes(plan: Partial<PricingPlan>): number {
  return plan.live_minutes ?? plan.live_credit_minutes ?? 0;
}

export function planUnits(plan: Partial<PricingPlan>) {
  return {
    live: planLiveMinutes(plan),
    photo: plan.photo_units ?? 0,
    video: plan.video_units ?? 0,
  };
}

/** A sellable plan carries at least one of the three wallets. */
export function isPricedPlan(plan: PricingPlan): boolean {
  const { live, photo, video } = planUnits(plan);
  return plan.checkout_enabled === true && live + photo + video > 0;
}

function giftOf(plan: PricingPlan) {
  const { photo, video } = planUnits(plan);
  const gift = gifts[plan.code] ?? {};
  // A gift larger than the total would be a stale table: ignore it rather than show a negative main line.
  return {
    photo: gift.photo && gift.photo <= photo ? gift.photo : 0,
    video: gift.video && gift.video <= video ? gift.video : 0,
  };
}

/** The block is read from what the customer pays for, not from the gift: Live Standard gifts a video and stays "AI livestream". */
export function planGroup(plan: PricingPlan): PlanGroup {
  const units = planUnits(plan);
  const live = units.live;
  const video = units.video - giftOf(plan).video;
  if (live > 0 && video > 0) return "combo";
  if (live > 0) return "live";
  if (video > 0) return "video";
  return "photo";
}

export function planLines(plan: PricingPlan): PlanLine[] {
  const { live, photo, video } = planUnits(plan);
  const { photo: giftPhoto, video: giftVideo } = giftOf(plan);
  const lines: PlanLine[] = [];
  if (live > 0) lines.push({ text: `${count(live)} phút AI live`, gift: false });
  if (photo - giftPhoto > 0) lines.push({ text: `${count(photo - giftPhoto)} ảnh`, gift: false });
  if (video - giftVideo > 0) lines.push({ text: `${count(video - giftVideo)} video`, gift: false });
  // One gift line, however many kinds: "Tặng 1 video và 10 ảnh".
  const given = [
    giftVideo ? `${count(giftVideo)} video` : "",
    giftPhoto ? `${count(giftPhoto)} ảnh` : "",
  ].filter(Boolean);
  if (given.length) lines.push({ text: `Tặng ${given.join(" và ")}`, gift: true });
  return lines;
}

/** The same lines as one sentence, for checkout and the payment result. */
export function planSummaryText(plan: PricingPlan): string {
  return planLines(plan)
    .map((line) => line.text)
    .join(", ");
}

/** Plans split into the four blocks, each cheapest first. Empty blocks are left out. */
export function groupPlans<P extends PricingPlan>(
  plans: P[],
): { id: PlanGroup; title: string; note?: string; items: PlanView<P>[] }[] {
  const views: PlanView<P>[] = plans.filter(isPricedPlan).map((plan) => ({
    plan,
    group: planGroup(plan),
    badge: plan.badge?.trim() || (plan.code === suggested ? suggestedBadge : ""),
    featured: plan.code === suggested || plan.featured === true,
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
export function commonValidityDays(plans: PricingPlan[]): number | null {
  const days = new Set(
    plans.map((plan) =>
      (plan.credit_validity_seconds ?? 0) > 0 ? plan.credit_validity_seconds! / 86_400 : 0,
    ),
  );
  const [only] = [...days];
  return days.size === 1 && only !== undefined && only > 0 && Number.isInteger(only) ? only : null;
}

/** The lowest price of a block, for the "từ …đ" under each entrance. */
export function fromPrice(items: PlanView<PricingPlan>[]): number {
  return Math.min(...items.map((view) => view.plan.amount_vnd));
}
