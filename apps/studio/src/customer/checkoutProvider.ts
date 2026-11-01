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
    provider && isTrustedCheckoutURL(session.checkout_url, provider.checkout_host_suffixes),
  );
}
