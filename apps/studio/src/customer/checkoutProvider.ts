import type { PaymentProvider } from "./types";

// The payment provider the first release sells through. One place to change it; the API accepts both.
export const CHECKOUT_PROVIDER: PaymentProvider = "payos";

const checkoutHosts: Record<PaymentProvider, string> = { momo: "momo.vn", payos: "payos.vn" };

// A checkout address is followed only when it is https and on the provider's own domain.
export function isTrustedCheckoutURL(rawURL: string, provider: PaymentProvider): boolean {
  try {
    const parsed = new URL(rawURL);
    const host = checkoutHosts[provider];
    return (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      (!parsed.port || parsed.port === "443") &&
      (parsed.hostname === host || parsed.hostname.endsWith(`.${host}`))
    );
  } catch {
    return false;
  }
}
