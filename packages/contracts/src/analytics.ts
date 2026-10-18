import { normalizeRoutePath, routePaths } from "./routes.ts";

export type WebAnalyticsPreference = "granted" | "denied" | "unset" | "blocked";
export type WebAnalyticsDeviceClass = "mobile" | "tablet" | "desktop";

export interface WebAnalyticsEvent {
  event_id: string;
  event_type: "page_view" | "click" | "activity_heartbeat";
  session_id: string;
  path: string;
  target_key?: string;
  referrer_host?: string;
  device_class: WebAnalyticsDeviceClass;
  occurred_at: string;
}

export interface WebAnalyticsCollector {
  trackPageView(path?: string): void;
  flush(useBeacon?: boolean): void;
  destroy(): void;
}

export interface WebAnalyticsCollectorOptions {
  endpoint?: string;
  sessionTimeoutMs?: number;
  flushDelayMs?: number;
  heartbeatIntervalMs?: number;
}

const preferenceStorageKey = "livento.analytics.preference";
const preferenceVersionStorageKey = "livento.analytics.preference.version";
const analyticsConsentVersion = "2";
const heartbeatActiveWindowMs = 60_000;
const sessionStorageKey = "livento.analytics.session";
const consentEndpoint = "/api/v1/analytics/web-traffic/consent";
const eventsEndpoint = "/api/v1/analytics/web-traffic/events";
const targetPattern = /^[A-Za-z0-9._:/-]{1,120}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type PrivacyNavigator = Navigator & { globalPrivacyControl?: boolean };
type AnalyticsSession = { id: string; lastActivityAt: number };

function safeStorage(kind: "localStorage" | "sessionStorage"): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window[kind];
  } catch {
    return null;
  }
}

export function browserRequestsPrivacy(navigatorValue?: PrivacyNavigator): boolean {
  const browser =
    navigatorValue ??
    (typeof navigator === "undefined" ? undefined : (navigator as PrivacyNavigator));
  if (!browser) return false;
  return browser.globalPrivacyControl === true || browser.doNotTrack === "1";
}

export function readWebAnalyticsPreference(): WebAnalyticsPreference {
  if (browserRequestsPrivacy()) return "blocked";
  const storage = safeStorage("localStorage");
  const value = storage?.getItem(preferenceStorageKey);
  if (value === "denied") return "denied";
  if (value === "granted") {
    return storage?.getItem(preferenceVersionStorageKey) === analyticsConsentVersion
      ? "granted"
      : "unset";
  }
  return "unset";
}

function storeWebAnalyticsPreference(value: "granted" | "denied") {
  try {
    const storage = safeStorage("localStorage");
    storage?.setItem(preferenceStorageKey, value);
    storage?.setItem(preferenceVersionStorageKey, analyticsConsentVersion);
  } catch {
    // Consent still applies to the current page through the backend cookie.
  }
}

export async function applyWebAnalyticsPreference(
  requested: "granted" | "denied",
  endpoint = consentEndpoint,
): Promise<"granted" | "denied"> {
  const effective = requested === "granted" && browserRequestsPrivacy() ? "denied" : requested;
  storeWebAnalyticsPreference(effective);
  if (!endpoint.startsWith("/")) return effective;
  try {
    await fetch(endpoint, {
      method: "POST",
      credentials: "include",
      keepalive: true,
      headers: { "Content-Type": "application/json", "X-Livento-Client": "web-analytics" },
      body: JSON.stringify({ status: effective }),
    });
  } catch {
    // Analytics is optional and must never block navigation or Studio controls.
  }
  return effective;
}

export function normalizeAnalyticsPath(value: string): string {
  try {
    const parsed = new URL(value || "/", "https://livento.invalid");
    const path = parsed.pathname.startsWith("/") ? parsed.pathname : `/${parsed.pathname}`;
    return path.length <= 256 ? path : path.slice(0, 256);
  } catch {
    return "/";
  }
}

export function shouldCollectWebsiteAnalytics(value: string): boolean {
  const path = normalizeRoutePath(normalizeAnalyticsPath(value));
  return (
    path !== routePaths.studio &&
    path !== routePaths.runtimeOperations &&
    path !== routePaths.platformAdmin
  );
}

export function analyticsLinkTargetKey(href: string, currentOrigin: string): string | null {
  const normalizedHref = href.trim();
  if (!normalizedHref) return null;
  if (normalizedHref.startsWith("tel:")) return "contact:telephone";
  if (normalizedHref.startsWith("mailto:")) return "contact:email";
  try {
    const url = new URL(normalizedHref, currentOrigin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.origin === currentOrigin) return `link:${normalizeAnalyticsPath(url.pathname)}`;
    const host = url.hostname.toLowerCase();
    return targetPattern.test(`external:${host}`) ? `external:${host}` : "external:website";
  } catch {
    return null;
  }
}

function eventTargetKey(target: Element): string | null {
  const explicit = target.getAttribute("data-analytics-id")?.trim() ?? "";
  if (explicit) return targetPattern.test(explicit) ? explicit : null;
  if (target instanceof HTMLAnchorElement) {
    return analyticsLinkTargetKey(target.getAttribute("href") ?? "", window.location.origin);
  }
  return null;
}

function deviceClass(): WebAnalyticsDeviceClass {
  if (window.matchMedia("(max-width: 767px)").matches) return "mobile";
  if (window.matchMedia("(max-width: 1099px)").matches) return "tablet";
  return "desktop";
}

function referrerHost(): string {
  if (!document.referrer) return "";
  try {
    const url = new URL(document.referrer);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.hostname.toLowerCase().slice(0, 253)
      : "";
  } catch {
    return "";
  }
}

function randomUUID(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function analyticsSession(timeoutMs: number): AnalyticsSession {
  const storage = safeStorage("sessionStorage");
  const now = Date.now();
  if (storage) {
    try {
      const parsed = JSON.parse(
        storage.getItem(sessionStorageKey) ?? "null",
      ) as Partial<AnalyticsSession> | null;
      if (
        parsed &&
        typeof parsed.id === "string" &&
        uuidPattern.test(parsed.id) &&
        typeof parsed.lastActivityAt === "number" &&
        now - parsed.lastActivityAt <= timeoutMs
      ) {
        const current = { id: parsed.id, lastActivityAt: now };
        storage.setItem(sessionStorageKey, JSON.stringify(current));
        return current;
      }
    } catch {
      // Replace malformed browser state with a fresh session.
    }
  }
  const created = { id: randomUUID(), lastActivityAt: now };
  try {
    storage?.setItem(sessionStorageKey, JSON.stringify(created));
  } catch {
    // The in-memory session remains valid for this event.
  }
  return created;
}

export function createWebAnalyticsCollector(
  options: WebAnalyticsCollectorOptions = {},
): WebAnalyticsCollector {
  const endpoint = options.endpoint ?? eventsEndpoint;
  const sessionTimeoutMs = options.sessionTimeoutMs ?? 30 * 60 * 1000;
  const flushDelayMs = options.flushDelayMs ?? 750;
  const requestedHeartbeatIntervalMs = options.heartbeatIntervalMs ?? 30_000;
  const heartbeatIntervalMs =
    Number.isFinite(requestedHeartbeatIntervalMs) && requestedHeartbeatIntervalMs >= 5_000
      ? requestedHeartbeatIntervalMs
      : 30_000;
  let queue: WebAnalyticsEvent[] = [];
  let flushTimer: number | undefined;
  let heartbeatTimer: number | undefined;
  let lastPagePath = "";
  let lastPageAt = 0;
  let lastInteractionAt = Date.now();
  let destroyed = false;
  let consentWasGranted = readWebAnalyticsPreference() === "granted";
  let consentRevoked = false;

  const clearFlushTimer = () => {
    if (flushTimer === undefined) return;
    window.clearTimeout(flushTimer);
    flushTimer = undefined;
  };

  const stopHeartbeat = () => {
    if (heartbeatTimer === undefined) return;
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = undefined;
  };

  const discardPending = () => {
    queue = [];
    clearFlushTimer();
    stopHeartbeat();
  };

  const hasActiveConsent = () => {
    const granted = readWebAnalyticsPreference() === "granted";
    if (!granted && consentWasGranted) {
      consentRevoked = true;
      discardPending();
    } else if (granted && !consentWasGranted) {
      consentWasGranted = true;
    }
    return granted && !consentRevoked;
  };

  const scheduleFlush = () => {
    if (flushTimer !== undefined || destroyed || queue.length === 0) return;
    if (!hasActiveConsent()) {
      discardPending();
      return;
    }
    flushTimer = window.setTimeout(() => {
      flushTimer = undefined;
      flush(false);
    }, flushDelayMs);
  };

  const flush = (useBeacon = false) => {
    if (destroyed) return;
    if (!hasActiveConsent()) {
      discardPending();
      return;
    }
    if (queue.length === 0) {
      clearFlushTimer();
      return;
    }
    clearFlushTimer();
    const events = queue.splice(0, 20);
    const body = JSON.stringify({ events });
    if (useBeacon && typeof navigator.sendBeacon === "function") {
      const accepted = navigator.sendBeacon(
        endpoint,
        new Blob([body], { type: "application/json" }),
      );
      if (accepted) {
        if (queue.length > 0) scheduleFlush();
        return;
      }
    }
    void fetch(endpoint, {
      method: "POST",
      credentials: "include",
      keepalive: true,
      headers: { "Content-Type": "application/json", "X-Livento-Client": "web-analytics" },
      body,
    }).catch(() => undefined);
    if (queue.length > 0) scheduleFlush();
  };

  const enqueue = (
    event: Omit<WebAnalyticsEvent, "event_id" | "session_id" | "device_class" | "occurred_at">,
  ) => {
    if (destroyed || !endpoint.startsWith("/") || !hasActiveConsent()) return;
    const session = analyticsSession(sessionTimeoutMs);
    queue.push({
      ...event,
      event_id: randomUUID(),
      session_id: session.id,
      device_class: deviceClass(),
      occurred_at: new Date().toISOString(),
    });
    if (queue.length >= 20) flush(false);
    else scheduleFlush();
  };

  const trackPageView = (path = window.location.pathname) => {
    if (!shouldCollectWebsiteAnalytics(path)) {
      stopHeartbeat();
      return;
    }
    const normalizedPath = normalizeAnalyticsPath(path);
    const now = Date.now();
    if (normalizedPath === lastPagePath && now - lastPageAt < 1000) return;
    lastPagePath = normalizedPath;
    lastPageAt = now;
    const referral = referrerHost();
    enqueue({
      event_type: "page_view",
      path: normalizedPath,
      ...(referral ? { referrer_host: referral } : {}),
    });
  };

  const emitHeartbeat = () => {
    if (destroyed || !shouldCollectWebsiteAnalytics(window.location.pathname)) {
      stopHeartbeat();
      return;
    }
    if (document.visibilityState !== "visible") {
      stopHeartbeat();
      return;
    }
    if (!hasActiveConsent()) return;
    if (Date.now() - lastInteractionAt > heartbeatActiveWindowMs) return;
    const referral = referrerHost();
    enqueue({
      event_type: "activity_heartbeat",
      path: normalizeAnalyticsPath(window.location.pathname),
      ...(referral ? { referrer_host: referral } : {}),
    });
  };

  const startHeartbeat = () => {
    if (
      destroyed ||
      consentRevoked ||
      heartbeatTimer !== undefined ||
      document.visibilityState !== "visible" ||
      !shouldCollectWebsiteAnalytics(window.location.pathname) ||
      !hasActiveConsent()
    )
      return;
    heartbeatTimer = window.setInterval(emitHeartbeat, heartbeatIntervalMs);
  };

  const markActivity = () => {
    lastInteractionAt = Date.now();
    startHeartbeat();
  };

  const clickListener = (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return;
    const actionable = event.target.closest("a[href], [data-analytics-id]");
    if (!actionable) return;
    const targetKey = eventTargetKey(actionable);
    if (!targetKey) return;
    enqueue({
      event_type: "click",
      path: normalizeAnalyticsPath(window.location.pathname),
      target_key: targetKey,
    });
    if (actionable instanceof HTMLAnchorElement) flush(true);
  };

  const visibilityListener = () => {
    if (document.visibilityState === "hidden") {
      stopHeartbeat();
      flush(true);
      return;
    }
    startHeartbeat();
  };

  const pageHideListener = () => {
    stopHeartbeat();
    flush(true);
  };

  document.addEventListener("click", clickListener, { capture: true });
  document.addEventListener("pointerdown", markActivity, { capture: true, passive: true });
  document.addEventListener("keydown", markActivity, { capture: true });
  document.addEventListener("scroll", markActivity, { passive: true });
  document.addEventListener("touchstart", markActivity, { passive: true });
  document.addEventListener("visibilitychange", visibilityListener);
  window.addEventListener("focus", markActivity);
  window.addEventListener("pagehide", pageHideListener);
  startHeartbeat();

  return {
    trackPageView,
    flush,
    destroy() {
      if (destroyed) return;
      stopHeartbeat();
      flush(true);
      destroyed = true;
      clearFlushTimer();
      document.removeEventListener("click", clickListener, { capture: true });
      document.removeEventListener("pointerdown", markActivity, { capture: true });
      document.removeEventListener("keydown", markActivity, { capture: true });
      document.removeEventListener("scroll", markActivity);
      document.removeEventListener("touchstart", markActivity);
      document.removeEventListener("visibilitychange", visibilityListener);
      window.removeEventListener("focus", markActivity);
      window.removeEventListener("pagehide", pageHideListener);
    },
  };
}
