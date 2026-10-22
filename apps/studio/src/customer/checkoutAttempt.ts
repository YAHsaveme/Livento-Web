export type Attempt = { key: string; orderID?: string; createdAt?: number };

/** A key lives for one purchase intention: reused only for retries within this window. */
export const CHECKOUT_KEY_TTL_MS = 10 * 60_000;

/** Once an order reached a final state its key must never be sent again (the API would return that order). */
export function forgetCheckoutOrder(storage: Storage, orderID: string) {
  for (let i = storage.length - 1; i >= 0; i--) {
    const name = storage.key(i);
    if (!name?.startsWith("livento.checkout.")) continue;
    try {
      if ((JSON.parse(storage.getItem(name) || "{}") as Attempt).orderID === orderID)
        storage.removeItem(name);
    } catch {
      storage.removeItem(name);
    }
  }
}

/** Persist before sending: a lost response must not create a second order on retry. */
export function checkoutAttempt(storage: Storage, identity: string, now = Date.now()): Attempt {
  const storageKey = `livento.checkout.${identity}`;
  const raw = storage.getItem(storageKey);
  if (raw) {
    try {
      const saved = JSON.parse(raw) as Attempt;
      // No createdAt (older build) or past the TTL = expired: a new intention gets a new key.
      if (
        typeof saved.key === "string" &&
        saved.key.startsWith("checkout-") &&
        typeof saved.createdAt === "number" &&
        now - saved.createdAt >= 0 &&
        now - saved.createdAt < CHECKOUT_KEY_TTL_MS
      )
        return saved;
    } catch {
      /* Ignore malformed browser state. */
    }
  }
  const attempt = { key: `checkout-${crypto.randomUUID()}`, createdAt: now };
  storage.setItem(storageKey, JSON.stringify(attempt));
  return attempt;
}

export function saveCheckoutAttempt(storage: Storage, identity: string, attempt: Attempt | null) {
  const key = `livento.checkout.${identity}`;
  if (attempt) storage.setItem(key, JSON.stringify(attempt));
  else storage.removeItem(key);
}
