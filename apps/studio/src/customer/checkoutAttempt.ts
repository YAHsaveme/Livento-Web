export type Attempt = { key: string; orderID?: string; createdAt?: number };

/** A 400 on a key younger than this may just be an order still creating its payment link. */
export const KEY_RECOVERY_AFTER_MS = 90_000;
export const keyIsOldEnoughToRotate = (attempt: Attempt, now = Date.now()) =>
  typeof attempt.createdAt === "number" && now - attempt.createdAt >= KEY_RECOVERY_AFTER_MS;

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
export function checkoutAttempt(storage: Storage, identity: string): Attempt {
  const storageKey = `livento.checkout.${identity}`;
  const raw = storage.getItem(storageKey);
  if (raw) {
    try {
      const saved = JSON.parse(raw) as Attempt;
      if (typeof saved.key === "string" && saved.key.startsWith("checkout-")) return saved;
    } catch {
      /* Ignore malformed browser state. */
    }
  }
  const attempt = { key: `checkout-${crypto.randomUUID()}`, createdAt: Date.now() };
  storage.setItem(storageKey, JSON.stringify(attempt));
  return attempt;
}

export function saveCheckoutAttempt(storage: Storage, identity: string, attempt: Attempt | null) {
  const key = `livento.checkout.${identity}`;
  if (attempt) storage.setItem(key, JSON.stringify(attempt));
  else storage.removeItem(key);
}
