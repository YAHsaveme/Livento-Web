import { ApiError } from "../api/errors.ts";
import type { PaymentCapabilities, PaymentProviderCapability } from "./types";

function normalizedSuffix(value: string): string | null {
  if (typeof value !== "string") return null;
  const suffix = value.trim().toLowerCase().replace(/^\./, "");
  if (suffix.length > 253 || !suffix.includes(".") || /^[\d.]+$/.test(suffix)) return null;
  const labels = suffix.split(".");
  return labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) &&
    /[a-z]/.test(labels[labels.length - 1])
    ? suffix
    : null;
}

export function isTrustedCheckoutURL(rawURL: string, hostSuffixes: string[]): boolean {
  try {
    const parsed = new URL(rawURL);
    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      (parsed.port && parsed.port !== "443")
    )
      return false;
    return (
      Array.isArray(hostSuffixes) &&
      hostSuffixes.some((value) => {
        const suffix = normalizedSuffix(value);
        return (
          suffix !== null && (parsed.hostname === suffix || parsed.hostname.endsWith(`.${suffix}`))
        );
      })
    );
  } catch {
    return false;
  }
}

export function availableCheckoutProviders(
  capabilities: PaymentCapabilities | null,
): PaymentProviderCapability[] {
  if (
    !capabilities ||
    capabilities.checkout_enabled !== true ||
    !Array.isArray(capabilities.providers)
  )
    return [];
  return capabilities.providers.filter(
    (provider) =>
      provider !== null &&
      typeof provider === "object" &&
      typeof provider.id === "string" &&
      provider.id.trim().length > 0 &&
      provider.enabled === true &&
      provider.checkout_available === true &&
      typeof provider.display_label === "string" &&
      provider.display_label.trim().length > 0 &&
      Array.isArray(provider.checkout_host_suffixes) &&
      provider.checkout_host_suffixes.some((value) => normalizedSuffix(value) !== null),
  );
}

export function defaultCheckoutProvider(capabilities: PaymentCapabilities): string {
  return (
    availableCheckoutProviders(capabilities).find(
      (provider) => provider.id === capabilities.default_provider,
    )?.id || ""
  );
}

export function isTrustedCheckoutSession(
  session: { provider: string; checkout_url: string },
  capabilities: PaymentCapabilities | null,
): boolean {
  const provider = availableCheckoutProviders(capabilities).find(
    (provider) => provider.id === session.provider,
  );
  return Boolean(
    provider &&
    isTrustedCheckoutURL(session.checkout_url, provider.checkout_host_suffixes) &&
    (session.provider !== "payos" || isTrustedLegacyCheckoutSession(session)),
  );
}

export function validatePaymentCapabilities(value: unknown): PaymentCapabilities {
  const data = value as PaymentCapabilities | null;
  if (
    !data ||
    data.version !== 1 ||
    typeof data.checkout_enabled !== "boolean" ||
    typeof data.observed_at !== "string" ||
    !Number.isFinite(Date.parse(data.observed_at)) ||
    !(data.default_provider === null || typeof data.default_provider === "string") ||
    !Array.isArray(data.providers) ||
    !data.providers.every(
      (provider) =>
        provider &&
        typeof provider.id === "string" &&
        provider.id.trim() &&
        typeof provider.enabled === "boolean" &&
        typeof provider.checkout_available === "boolean" &&
        (!(provider.enabled && provider.checkout_available) ||
          (typeof provider.display_label === "string" &&
            provider.display_label.trim().length > 0 &&
            Array.isArray(provider.checkout_host_suffixes) &&
            provider.checkout_host_suffixes.length > 0 &&
            provider.checkout_host_suffixes.every((suffix) => normalizedSuffix(suffix) !== null))),
    )
  ) {
    throw new ApiError("Invalid payment capabilities", "INVALID_RESPONSE", 200);
  }
  return data;
}

/** Endpoint absence alone enables the pre-capabilities PayOS contract. */
export function isLegacyCapabilitiesError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 405);
}
export function isTrustedLegacyCheckoutSession(session: {
  provider: string;
  checkout_url: string;
}): boolean {
  return session.provider === "payos" && isTrustedCheckoutURL(session.checkout_url, ["payos.vn"]);
}

/**
 * Provider name shown on the pay button. Capability-driven checkout shows only the verified server
 * display_label; the exact "PayOS" fallback exists solely for the pre-capabilities PayOS contract.
 */
export function checkoutProviderLabel({
  selectedCapability,
  legacyPayOS,
  selectedProvider,
}: {
  selectedCapability: PaymentProviderCapability | undefined;
  legacyPayOS: boolean;
  selectedProvider: string;
}): string {
  if (selectedCapability) return selectedCapability.display_label;
  return legacyPayOS && selectedProvider === "payos" ? "PayOS" : "";
}

/** Shared by the payment button and checkout initiation guard. */
export function isCheckoutReady({
  submitting,
  tenantID,
  selectedProvider,
  legacyPayOS,
  capabilities,
}: {
  submitting: boolean;
  tenantID: string;
  selectedProvider: string;
  legacyPayOS: boolean;
  capabilities: PaymentCapabilities | null;
}): boolean {
  return Boolean(
    !submitting &&
    tenantID &&
    selectedProvider &&
    (legacyPayOS ||
      availableCheckoutProviders(capabilities).some(
        (provider) => provider.id === selectedProvider,
      )),
  );
}
