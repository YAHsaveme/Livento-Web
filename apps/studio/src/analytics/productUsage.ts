import {
  browserRequestsPrivacy,
  type WebAnalyticsPreference,
} from "../../../../packages/contracts/src/analytics.ts";
import type { BackendModuleKey } from "../types.ts";

const preferenceKey = "livento.studio.analytics.preference";
const policyVersion = "1";
// Consent belongs to the signed-in account, so every stored choice is scoped by user id.
const scoped = (key: string, userID: string) => `${key}.${userID}`;
const consentPath = "/analytics/product-usage/consent";

export interface ProductUsageClient {
  userID: string;
  request<T>(
    path: string,
    options: { method?: string; body?: unknown; optional?: boolean },
  ): Promise<T>;
}

// "off": API disabled/missing or the session may not use it (silent, never retried);
// "ignore": transient/validation failure of one batch.
export function productUsageErrorKind(error: unknown): "off" | "ignore" {
  const { code, status } = (error ?? {}) as { code?: string; status?: number };
  return code === "PRODUCT_USAGE_DISABLED" || status === 404 || status === 401 || status === 403
    ? "off"
    : "ignore";
}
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

export function readStudioAnalyticsPreference(userID: string): WebAnalyticsPreference {
  if (browserRequestsPrivacy()) return "blocked";
  if (!userID) return "unset";
  try {
    if (typeof window === "undefined") return "unset";
    const value = window.localStorage.getItem(scoped(preferenceKey, userID));
    if (value === "denied") return "denied";
    return value === "granted" && window.localStorage.getItem(scoped(versionKey, userID)) === "1"
      ? "granted"
      : "unset";
  } catch {
    return "unset";
  }
}

function storeStudioAnalyticsPreference(userID: string, value: "granted" | "denied" | null) {
  try {
    if (value) {
      window.localStorage.setItem(scoped(preferenceKey, userID), value);
      window.localStorage.setItem(scoped(versionKey, userID), "1");
    } else {
      window.localStorage.removeItem(scoped(preferenceKey, userID));
      window.localStorage.removeItem(scoped(versionKey, userID));
    }
  } catch {
    // Unavailable storage fails closed for Studio collection.
  }
  if (typeof window !== "undefined") window.dispatchEvent?.(new Event(preferenceChanged));
}

function beginPreferenceMutation(userID: string, intent: "granted" | "denied") {
  const token = crypto.randomUUID();
  try {
    window.localStorage.setItem(scoped(preferenceMutationKey, userID), token);
    window.localStorage.setItem(scoped(preferenceIntentKey, userID), intent);
  } catch {
    // Same-tab sequencing still protects the preference when storage is unavailable.
  }
  return token;
}

function preferenceMutationIsCurrent(userID: string, operation: number, token: string) {
  if (operation !== preferenceMutationSequence) return false;
  try {
    const stored = window.localStorage.getItem(scoped(preferenceMutationKey, userID));
    return stored === null || stored === token;
  } catch {
    return true;
  }
}

function currentPreferenceIntent(userID: string): "granted" | "denied" | null {
  try {
    const value = window.localStorage.getItem(scoped(preferenceIntentKey, userID));
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

function alignPreferenceIntentWithStoredChoice(userID: string) {
  try {
    const current = readStudioAnalyticsPreference(userID);
    if (current === "granted" || current === "denied")
      window.localStorage.setItem(scoped(preferenceIntentKey, userID), current);
    else window.localStorage.removeItem(scoped(preferenceIntentKey, userID));
  } catch {
    // Storage failure already leaves analytics collection closed unless a grant is readable.
  }
}

// Authenticated (Bearer + refresh-on-401) through the Studio API client. Never raw fetch.
async function postConsent(
  client: ProductUsageClient,
  status: "granted" | "denied",
  onUnavailable?: () => void,
) {
  try {
    await client.request(consentPath, {
      method: "POST",
      body: { status, policy_version: policyVersion },
      optional: true,
    });
    return true;
  } catch (error) {
    // Analytics is optional: disabled/unauthorised hides the prompt, anything else stays silent.
    if (productUsageErrorKind(error) === "off") onUnavailable?.();
    return false;
  }
}

export async function applyStudioAnalyticsPreference(
  requested: "granted" | "denied",
  client: ProductUsageClient,
  enabled = productUsageEnabled(),
  onUnavailable?: () => void,
): Promise<WebAnalyticsPreference> {
  const user = client.userID;
  if (!enabled || !user) return readStudioAnalyticsPreference(user);
  const operation = ++preferenceMutationSequence;
  const effective = browserRequestsPrivacy() ? "denied" : requested;
  const mutationToken = beginPreferenceMutation(user, effective);
  if (effective === "denied") {
    // Withdrawal stops collection locally first, then tells the server (re-sent on next sync).
    storeStudioAnalyticsPreference(user, "denied");
    await postConsent(client, "denied", onUnavailable);
    return preferenceMutationIsCurrent(user, operation, mutationToken)
      ? "denied"
      : readStudioAnalyticsPreference(user);
  }
  const synced = await postConsent(client, "granted", onUnavailable);
  if (!preferenceMutationIsCurrent(user, operation, mutationToken)) {
    if (currentPreferenceIntent(user) === "denied")
      await postConsent(client, "denied", onUnavailable);
    return readStudioAnalyticsPreference(user);
  }
  if (!synced) {
    alignPreferenceIntentWithStoredChoice(user);
    return readStudioAnalyticsPreference(user);
  }
  storeStudioAnalyticsPreference(user, "granted");
  return "granted";
}

// Reads the account's server-side choice once per Studio session. The local value is only a
// cache: collection starts after this resolves "on". Any failure resolves "off" (no retry loop).
export async function syncStudioAnalyticsConsent(
  client: ProductUsageClient,
  enabled = productUsageEnabled(),
): Promise<"on" | "off"> {
  const user = client.userID;
  if (!enabled || !user || browserRequestsPrivacy()) return "off";
  try {
    const server = await client.request<{ status?: string }>(consentPath, { optional: true });
    const local = readStudioAnalyticsPreference(user);
    if (server?.status === "granted") {
      // A local denial whose server write failed is still pending: finish the withdrawal.
      if (local === "denied") await postConsent(client, "denied");
      else storeStudioAnalyticsPreference(user, "granted");
    } else if (server?.status === "denied") storeStudioAnalyticsPreference(user, "denied");
    else if (local === "granted") storeStudioAnalyticsPreference(user, null);
    return "on";
  } catch {
    return "off";
  }
}

export interface ProductUsageCollectorOptions {
  enabled?: boolean;
  userID: string;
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
    if (readStudioAnalyticsPreference(options.userID) !== "granted") {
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
