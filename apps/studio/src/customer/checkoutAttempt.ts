type Attempt = { key: string; orderID?: string };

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
  const attempt = { key: `checkout-${crypto.randomUUID()}` };
  storage.setItem(storageKey, JSON.stringify(attempt));
  return attempt;
}

export function saveCheckoutAttempt(storage: Storage, identity: string, attempt: Attempt | null) {
  const key = `livento.checkout.${identity}`;
  if (attempt) storage.setItem(key, JSON.stringify(attempt));
  else storage.removeItem(key);
}
