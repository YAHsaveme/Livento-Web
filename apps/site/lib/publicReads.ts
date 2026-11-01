// The deadline includes body parsing, even when transport ignores cancellation.
export function deadlineRead<T>(read: (signal: AbortSignal) => Promise<T>, timeoutMs = 10_000) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  let cancel = () => {};
  const stopped = new Promise<never>((_, reject) => {
    cancel = () => {
      controller.abort();
      reject(new Error("cancelled"));
    };
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("timeout"));
    }, timeoutMs);
  });
  const promise = Promise.race([
    Promise.resolve().then(() => read(controller.signal)),
    stopped,
  ]).finally(() => clearTimeout(timer));
  return { promise, cancel };
}

export interface TopupBenefitGroup {
  title: string;
  items: string[];
}

export interface TopupPack {
  code: string;
  name: string;
  amount_vnd: number;
  live_credit_minutes: number;
  credit_validity_seconds?: number | null;
  checkout_enabled?: boolean;
  product_kind?: string;
  // Optional presentation facts supplied by the customer API; never invented client-side.
  description?: string;
  badge?: string;
  value_note?: string;
  cta_label?: string;
  featured?: boolean;
  original_amount_vnd?: number;
  discount_amount_vnd?: number;
  discount_percent?: number;
  features?: string[];
  benefit_groups?: TopupBenefitGroup[];
}

const isText = (value: unknown) => typeof value === "string";
const isStrings = (value: unknown) => Array.isArray(value) && value.every(isText);
const isAmount = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Optional presentation fields may be absent, but a present field must have its documented shape. */
function validatePresentation(item: TopupPack) {
  const text = [item.description, item.badge, item.value_note, item.cta_label];
  const amounts = [item.original_amount_vnd, item.discount_amount_vnd, item.discount_percent];
  if (
    text.some((value) => value != null && !isText(value)) ||
    amounts.some((value) => value != null && !isAmount(value)) ||
    (item.featured != null && typeof item.featured !== "boolean") ||
    (item.features != null && !isStrings(item.features)) ||
    (item.benefit_groups != null &&
      (!Array.isArray(item.benefit_groups) ||
        item.benefit_groups.some(
          (group) =>
            !group || typeof group !== "object" || !isText(group.title) || !isStrings(group.items),
        )))
  ) {
    throw new Error("bad pack");
  }
}

export function parseTopups(body: unknown): TopupPack[] {
  if (!body || typeof body !== "object") throw new Error("bad envelope");
  const envelope = body as { success?: boolean; data?: unknown[] };
  if (envelope.success === false || !Array.isArray(envelope.data)) throw new Error("bad envelope");
  const packs: TopupPack[] = [];
  const codes = new Set<string>();
  for (const value of envelope.data) {
    if (!value || typeof value !== "object") throw new Error("bad pack");
    const item = value as TopupPack;
    if (item.checkout_enabled !== true || item.product_kind !== "topup") continue;
    if (
      typeof item.code !== "string" ||
      !item.code.trim() ||
      codes.has(item.code) ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      typeof item.amount_vnd !== "number" ||
      !Number.isFinite(item.amount_vnd) ||
      item.amount_vnd <= 0 ||
      typeof item.live_credit_minutes !== "number" ||
      !Number.isFinite(item.live_credit_minutes) ||
      item.live_credit_minutes <= 0 ||
      (item.credit_validity_seconds != null &&
        (typeof item.credit_validity_seconds !== "number" ||
          !Number.isFinite(item.credit_validity_seconds) ||
          item.credit_validity_seconds <= 0))
    ) {
      throw new Error("bad pack");
    }
    codes.add(item.code);
    validatePresentation(item);
    packs.push(item);
  }
  return packs;
}

export async function readPublicSession(signal: AbortSignal): Promise<boolean | null> {
  const response = await fetch("/api/v1/auth/refresh", {
    method: "POST",
    credentials: "include",
    signal,
    headers: { "Content-Type": "application/json", "X-Livento-Client": "web" },
    body: "{}",
  });
  if (response.status === 401) return false;
  if (!response.ok) return null;
  const payload = await response.json();
  const token = (payload?.data ?? payload)?.access_token;
  return typeof token === "string" && token.length > 0 ? true : null;
}
