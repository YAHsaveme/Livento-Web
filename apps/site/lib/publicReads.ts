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

export interface PublicPlan {
  code: string;
  name: string;
  amount_vnd: number;
  checkout_enabled: boolean;
  credit_validity_seconds?: number | null;
  live_minutes?: number;
  live_credit_minutes?: number;
  photo_units?: number;
  video_units?: number;
  badge?: string;
  featured?: boolean;
}

const optionalCount = (value: unknown) =>
  value == null || (typeof value === "number" && Number.isFinite(value) && value >= 0);

/** Reads GET /api/v1/customer/plans. A malformed envelope or plan throws, so the page shows the retry state instead of a wrong price. */
export function parsePlans(body: unknown): PublicPlan[] {
  if (!body || typeof body !== "object") throw new Error("bad envelope");
  const envelope = body as { success?: boolean; data?: unknown[] };
  if (envelope.success === false || !Array.isArray(envelope.data)) throw new Error("bad envelope");
  const plans: PublicPlan[] = [];
  const codes = new Set<string>();
  for (const value of envelope.data) {
    if (!value || typeof value !== "object") throw new Error("bad plan");
    const item = value as PublicPlan;
    if (item.checkout_enabled !== true) continue;
    if (
      typeof item.code !== "string" ||
      !item.code.trim() ||
      codes.has(item.code) ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      typeof item.amount_vnd !== "number" ||
      !Number.isFinite(item.amount_vnd) ||
      item.amount_vnd <= 0 ||
      !optionalCount(item.live_minutes) ||
      !optionalCount(item.live_credit_minutes) ||
      !optionalCount(item.photo_units) ||
      !optionalCount(item.video_units) ||
      (item.credit_validity_seconds != null &&
        (typeof item.credit_validity_seconds !== "number" ||
          !Number.isFinite(item.credit_validity_seconds) ||
          item.credit_validity_seconds <= 0)) ||
      (item.badge != null && typeof item.badge !== "string") ||
      (item.featured != null && typeof item.featured !== "boolean")
    ) {
      throw new Error("bad plan");
    }
    codes.add(item.code);
    plans.push(item);
  }
  return plans;
}

export async function readPublicSession(signal: AbortSignal): Promise<boolean | null> {
  const response = await fetch("/api/v1/auth/refresh", {
    method: "POST",
    credentials: "include",
    signal,
    headers: { "Content-Type": "application/json", "X-Livento-Client": "web" },
    body: "{}",
  });
  // 401 = expired/unknown cookie; 400 = no refresh cookie at all (a first-time visitor). Both are "signed out".
  if (response.status === 401 || response.status === 400) return false;
  if (!response.ok) return null;
  const payload = await response.json();
  const token = (payload?.data ?? payload)?.access_token;
  return typeof token === "string" && token.length > 0 ? true : null;
}
