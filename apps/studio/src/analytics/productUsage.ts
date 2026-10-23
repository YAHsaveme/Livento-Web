import {
  browserRequestsPrivacy,
  type WebAnalyticsPreference,
} from "../../../../packages/contracts/src/analytics.ts";
import type { BackendModuleKey } from "../types.ts";

const preferenceKey = "livento.studio.analytics.preference";
export function productUsageEnabled(value = import.meta.env?.VITE_LIVENTO_PRODUCT_USAGE_ENABLED) {
  return value === "true";
}
const versionKey = "livento.studio.analytics.preference.version";
const preferenceChanged = "livento:studio-analytics-preference";
const preferenceMutationKey = "livento.studio.analytics.preference.mutation";
const preferenceIntentKey = "livento.studio.analytics.preference.intent";
let preferenceMutationSequence = 0;
const routes = new Set<BackendModuleKey>([
  "command",
  "live-studio",
  "workspace",
  "ai-host",
  "products",
  "stream",
  "platform",
  "moderation",
  "assets",
  "realtime",
  "usage",
  "analytics",
  "audit",
]);
const features = new Set(["project_create", "live_prepare"]);

export interface ProductUsageEvent {
  event_id: string;
  event_type: "session_start" | "activity_heartbeat" | "screen_view" | "feature_use";
  session_id: string;
  route_key: BackendModuleKey;
  feature_key?: "project_create" | "live_prepare";
  device_class: "mobile" | "tablet" | "desktop";
  occurred_at: string;
}

export function readStudioAnalyticsPreference(): WebAnalyticsPreference {
  if (browserRequestsPrivacy()) return "blocked";
  try {
    if (typeof window === "undefined") return "unset";
    const value = window.localStorage.getItem(preferenceKey);
    if (value === "denied") return "denied";
    return value === "granted" && window.localStorage.getItem(versionKey) === "1"
      ? "granted"
      : "unset";
  } catch {
    return "unset";
  }
}

function storeStudioAnalyticsPreference(value: "granted" | "denied") {
  try {
    window.localStorage.setItem(preferenceKey, value);
    window.localStorage.setItem(versionKey, "1");
  } catch {
    // Unavailable storage fails closed for Studio collection.
  }
  if (typeof window !== "undefined") window.dispatchEvent?.(new Event(preferenceChanged));
}

function studioConsentEndpoint(apiBaseURL = "/api/v1") {
  return `${apiBaseURL.replace(/\/$/, "")}/analytics/product-usage/consent`;
}

function clearStudioAnalyticsPreference() {
  try {
    window.localStorage.removeItem(preferenceKey);
    window.localStorage.removeItem(versionKey);
  } catch {
    // Unavailable storage already fails closed.
  }
  if (typeof window !== "undefined") window.dispatchEvent?.(new Event(preferenceChanged));
}

function beginPreferenceMutation(intent: "granted" | "denied") {
  const token = crypto.randomUUID();
  try {
    window.localStorage.setItem(preferenceMutationKey, token);
    window.localStorage.setItem(preferenceIntentKey, intent);
  } catch {
    // Same-tab sequencing still protects the preference when storage is unavailable.
  }
  return token;
}

function preferenceMutationIsCurrent(operation: number, token: string) {
  if (operation !== preferenceMutationSequence) return false;
  try {
    const stored = window.localStorage.getItem(preferenceMutationKey);
    return stored === null || stored === token;
  } catch {
    return true;
  }
}

function currentPreferenceIntent(): "granted" | "denied" | null {
  try {
    const value = window.localStorage.getItem(preferenceIntentKey);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

function alignPreferenceIntentWithStoredChoice() {
  try {
    const current = readStudioAnalyticsPreference();
    if (current === "granted" || current === "denied")
      window.localStorage.setItem(preferenceIntentKey, current);
    else window.localStorage.removeItem(preferenceIntentKey);
  } catch {
    // Storage failure already leaves analytics collection closed unless a grant is readable.
  }
}

async function syncStudioAnalyticsPreference(status: "granted" | "denied", apiBaseURL?: string) {
  try {
    const response = await fetch(studioConsentEndpoint(apiBaseURL), {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      credentials: "include",
      keepalive: true,
      headers: { "Content-Type": "application/json", "X-Livento-Client": "studio-analytics" },
      body: JSON.stringify({ status }),
    });
    return response.ok;
  } catch {
    // Analytics is optional. Server-side cookie enforcement remains authoritative.
    return false;
  }
}

export async function applyStudioAnalyticsPreference(
  requested: "granted" | "denied",
  apiBaseURL?: string,
  enabled = productUsageEnabled(),
): Promise<WebAnalyticsPreference> {
  if (!enabled) return readStudioAnalyticsPreference();
  const operation = ++preferenceMutationSequence;
  const effective = browserRequestsPrivacy() ? "denied" : requested;
  const mutationToken = beginPreferenceMutation(effective);
  if (effective === "denied") {
    storeStudioAnalyticsPreference("denied");
    await syncStudioAnalyticsPreference("denied", apiBaseURL);
    return preferenceMutationIsCurrent(operation, mutationToken)
      ? "denied"
      : readStudioAnalyticsPreference();
  }
  const synced = await syncStudioAnalyticsPreference("granted", apiBaseURL);
  if (!preferenceMutationIsCurrent(operation, mutationToken)) {
    if (currentPreferenceIntent() === "denied")
      await syncStudioAnalyticsPreference("denied", apiBaseURL);
    return readStudioAnalyticsPreference();
  }
  if (!synced) {
    alignPreferenceIntentWithStoredChoice();
    return readStudioAnalyticsPreference();
  }
  storeStudioAnalyticsPreference("granted");
  return "granted";
}

export interface ProductUsageCollectorOptions {
  enabled?: boolean;
  initialRouteKey: string;
  heartbeatIntervalMs?: number;
  flushDelayMs?: number;
  send(events: ProductUsageEvent[]): Promise<unknown> | void;
}

export function createProductUsageCollector(options: ProductUsageCollectorOptions) {
  const sessionID = crypto.randomUUID();
  const requestedInterval = options.heartbeatIntervalMs ?? 30_000;
  const interval =
    Number.isFinite(requestedInterval) && requestedInterval >= 5_000 ? requestedInterval : 30_000;
  const requestedDelay = options.flushDelayMs ?? 750;
  const flushDelay = Number.isFinite(requestedDelay) && requestedDelay >= 0 ? requestedDelay : 750;
  let route = options.initialRouteKey;
  let pending: ProductUsageEvent[] = [];
  let heartbeat: number | undefined;
  let flushTimer: number | undefined;
  let lastActivity = Date.now();
  let stopped = false;
  let started = false;
  const validRoute = (value: string): value is BackendModuleKey =>
    routes.has(value as BackendModuleKey);
  const stopTimer = () => {
    if (heartbeat !== undefined) window.clearInterval(heartbeat);
    heartbeat = undefined;
  };
  const discard = () => {
    if (pending.some((event) => event.event_type === "session_start")) started = false;
    pending = [];
    if (flushTimer !== undefined) window.clearTimeout(flushTimer);
    flushTimer = undefined;
    stopTimer();
  };
  const authorized = () => {
    if (!(options.enabled ?? productUsageEnabled())) {
      discard();
      return false;
    }
    if (stopped) return false;
    if (readStudioAnalyticsPreference() !== "granted") {
      stopped = true;
      discard();
      return false;
    }
    return true;
  };
  const flush = () => {
    if (flushTimer !== undefined) window.clearTimeout(flushTimer);
    flushTimer = undefined;
    if (!authorized()) return;
    if (document.visibilityState !== "visible") {
      discard();
      return;
    }
    if (!pending.length) return;
    const events = pending.splice(0, 20);
    try {
      void Promise.resolve(options.send(events)).catch(() => undefined);
    } catch {
      /* Optional telemetry cannot break Studio. */
    }
  };
  const enqueue = (
    eventType: ProductUsageEvent["event_type"],
    routeKey: string,
    featureKey?: ProductUsageEvent["feature_key"],
  ) => {
    if (!authorized() || document.visibilityState !== "visible" || !validRoute(routeKey)) return;
    pending.push({
      event_id: crypto.randomUUID(),
      event_type: eventType,
      session_id: sessionID,
      route_key: routeKey,
      ...(featureKey ? { feature_key: featureKey } : {}),
      device_class: window.matchMedia("(max-width: 767px)").matches
        ? "mobile"
        : window.matchMedia("(max-width: 1099px)").matches
          ? "tablet"
          : "desktop",
      occurred_at: new Date(Date.now()).toISOString(),
    });
    if (pending.length >= 20) flush();
    else if (flushTimer === undefined) flushTimer = window.setTimeout(flush, flushDelay);
  };
  const resume = () => {
    if (!authorized() || document.visibilityState !== "visible" || !validRoute(route)) return;
    if (!started) {
      started = true;
      enqueue("session_start", route);
    }
    if (heartbeat === undefined)
      heartbeat = window.setInterval(() => {
        if (!authorized()) return;
        if (document.visibilityState !== "visible") {
          stopTimer();
          return;
        }
        if (Date.now() - lastActivity <= 60_000) enqueue("activity_heartbeat", route);
      }, interval);
  };
  const visibility = () => {
    if (document.visibilityState !== "visible") discard();
    else resume();
  };
  const activity = () => {
    lastActivity = Date.now();
    resume();
  };
  const consent = () => {
    authorized();
  };
  const interactions = ["pointerdown", "keydown", "scroll", "touchstart"];
  document.addEventListener("visibilitychange", visibility);
  for (const type of interactions) document.addEventListener(type, activity, { passive: true });
  window.addEventListener("storage", consent);
  window.addEventListener(preferenceChanged, consent);
  resume();
  return {
    trackScreen(value: string) {
      if (!validRoute(value)) return;
      route = value;
      enqueue("screen_view", route);
    },
    trackFeature(value: string, routeKey = route) {
      if (!features.has(value) || !validRoute(routeKey)) return;
      enqueue("feature_use", routeKey, value as ProductUsageEvent["feature_key"]);
    },
    destroy() {
      stopped = true;
      discard();
      document.removeEventListener("visibilitychange", visibility);
      for (const type of interactions) document.removeEventListener(type, activity);
      window.removeEventListener("storage", consent);
      window.removeEventListener(preferenceChanged, consent);
    },
  };
}
