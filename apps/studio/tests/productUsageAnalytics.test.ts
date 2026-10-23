import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { afterEach, test } from "node:test";
import {
  applyStudioAnalyticsPreference as applyPreference,
  createProductUsageCollector as createCollector,
  readStudioAnalyticsPreference,
  type ProductUsageEvent,
} from "../src/analytics/productUsage.ts";

const applyStudioAnalyticsPreference = (value: "granted" | "denied", base?: string) =>
  applyPreference(value, base, true);
const createProductUsageCollector = (options: Parameters<typeof createCollector>[0]) =>
  createCollector({ ...options, enabled: true });

const webPreferenceKey = "livento.analytics.preference";
const webPreferenceVersionKey = "livento.analytics.preference.version";
const studioPreferenceKey = "livento.studio.analytics.preference";
const studioPreferenceVersionKey = "livento.studio.analytics.preference.version";
const studioPreferenceMutationKey = "livento.studio.analytics.preference.mutation";
const studioPreferenceIntentKey = "livento.studio.analytics.preference.intent";

type Listener = () => void;
type TimerRecord = { callback: () => void; delay: number };

class MemoryStorage {
  #values = new Map<string, string>();
  get length() {
    return this.#values.size;
  }
  clear() {
    this.#values.clear();
  }
  getItem(key: string) {
    return this.#values.get(key) ?? null;
  }
  key(index: number) {
    return Array.from(this.#values.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.#values.delete(key);
  }
  setItem(key: string, value: string) {
    this.#values.set(key, value);
  }
}

interface FakeBrowser {
  localStorage: MemoryStorage;
  sessionStorage: MemoryStorage;
  document: { visibilityState: "visible" | "hidden" };
  intervals: Map<number, TimerRecord>;
  timeouts: Map<number, TimerRecord>;
  consentRequests: Array<{ url: string; body: string }>;
  dispatchDocument(type: string): void;
  dispatchWindow(type: string): void;
  runIntervals(): void;
  runTimeouts(): void;
}

const originalDescriptors = new Map<string, PropertyDescriptor | undefined>();
for (const key of ["window", "document", "navigator", "fetch"]) {
  originalDescriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
}
const originalDateNow = Date.now;

test("hiding before the first flush still sends session_start once on return", () => {
  const browser = installBrowser({ studioPreference: "granted" });
  const batches: ProductUsageEvent[][] = [];
  const collector = createProductUsageCollector({
    initialRouteKey: "live-studio",
    send: (events) => {
      batches.push(events);
    },
  });
  browser.document.visibilityState = "hidden";
  browser.dispatchDocument("visibilitychange");
  browser.document.visibilityState = "visible";
  browser.dispatchDocument("visibilitychange");
  browser.runTimeouts();
  assert.equal(batches.flat().filter((event) => event.event_type === "session_start").length, 1);
  collector.destroy();
});

test("hidden flush race still restarts an unsent product session", () => {
  const browser = installBrowser({ studioPreference: "granted" });
  const batches: ProductUsageEvent[][] = [];
  const collector = createProductUsageCollector({
    initialRouteKey: "live-studio",
    send: (events) => {
      batches.push(events);
    },
  });
  browser.document.visibilityState = "hidden";
  browser.runTimeouts();
  browser.document.visibilityState = "visible";
  browser.dispatchDocument("visibilitychange");
  browser.runTimeouts();
  assert.equal(batches.flat().filter((event) => event.event_type === "session_start").length, 1);
  collector.destroy();
});
test("revoking Studio consent discards the pending batch and stops the timer", async () => {
  const browser = installBrowser({ studioPreference: "granted" });
  const batches: ProductUsageEvent[][] = [];
  const collector = createProductUsageCollector({
    initialRouteKey: "live-studio",
    send: (events) => {
      batches.push(events);
    },
  });
  await applyStudioAnalyticsPreference("denied");
  browser.dispatchWindow("storage");
  browser.runTimeouts();
  browser.runIntervals();
  assert.equal(browser.intervals.size, 0);
  assert.equal(batches.length, 0);
  collector.destroy();
});

test("GPC and DNT override an explicit Studio grant", () => {
  for (const privacy of [{ globalPrivacyControl: true }, { doNotTrack: "1" }]) {
    const browser = installBrowser({ studioPreference: "granted" });
    replaceGlobal("navigator", privacy);
    let sends = 0;
    const collector = createProductUsageCollector({
      initialRouteKey: "live-studio",
      send: () => {
        sends++;
      },
    });
    assert.equal(readStudioAnalyticsPreference(), "blocked");
    browser.runTimeouts();
    assert.equal(browser.intervals.size, 0);
    assert.equal(sends, 0);
    collector.destroy();
  }
});

test("unsafe heartbeat intervals fall back and send failures remain optional", () => {
  for (const heartbeatIntervalMs of [0, -1, NaN, Infinity, 4_999]) {
    const browser = installBrowser({ studioPreference: "granted" });
    const collector = createProductUsageCollector({
      initialRouteKey: "live-studio",
      heartbeatIntervalMs,
      send: () => {
        throw new Error("offline");
      },
    });
    assert.equal(Array.from(browser.intervals.values())[0]?.delay, 30_000);
    assert.doesNotThrow(() => browser.runTimeouts());
    collector.destroy();
    assert.equal(browser.intervals.size, 0);
  }
});

function replaceGlobal(key: string, value: unknown) {
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
}

function installBrowser({
  studioPreference,
  marketingGranted = false,
  path = "/studio",
}: {
  studioPreference?: "granted" | "denied";
  marketingGranted?: boolean;
  path?: string;
} = {}): FakeBrowser {
  const localStorage = new MemoryStorage();
  const sessionStorage = new MemoryStorage();
  if (marketingGranted) {
    localStorage.setItem(webPreferenceKey, "granted");
    localStorage.setItem(webPreferenceVersionKey, "2");
  }
  if (studioPreference) {
    localStorage.setItem(studioPreferenceKey, studioPreference);
    localStorage.setItem(studioPreferenceVersionKey, "1");
  }
  const documentListeners = new Map<string, Set<Listener>>();
  const windowListeners = new Map<string, Set<Listener>>();
  const intervals = new Map<number, TimerRecord>();
  const timeouts = new Map<number, TimerRecord>();
  const consentRequests: Array<{ url: string; body: string }> = [];
  let nextTimer = 1;
  const on = (map: Map<string, Set<Listener>>, type: string, listener: Listener) => {
    const set = map.get(type) ?? new Set<Listener>();
    set.add(listener);
    map.set(type, set);
  };
  const off = (map: Map<string, Set<Listener>>, type: string, listener: Listener) => {
    map.get(type)?.delete(listener);
  };
  const fakeDocument = {
    visibilityState: "visible" as "visible" | "hidden",
    addEventListener(type: string, listener: Listener) {
      on(documentListeners, type, listener);
    },
    removeEventListener(type: string, listener: Listener) {
      off(documentListeners, type, listener);
    },
  };
  const fakeWindow = {
    localStorage,
    sessionStorage,
    location: { pathname: path },
    matchMedia() {
      return { matches: false };
    },
    addEventListener(type: string, listener: Listener) {
      on(windowListeners, type, listener);
    },
    removeEventListener(type: string, listener: Listener) {
      off(windowListeners, type, listener);
    },
    dispatchEvent(event: Event) {
      for (const listener of Array.from(windowListeners.get(event.type) ?? [])) listener();
      return true;
    },
    setTimeout(callback: () => void, delay = 0) {
      const id = nextTimer++;
      timeouts.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id: number) {
      timeouts.delete(id);
    },
    setInterval(callback: () => void, delay = 0) {
      const id = nextTimer++;
      intervals.set(id, { callback, delay });
      return id;
    },
    clearInterval(id: number) {
      intervals.delete(id);
    },
  };
  replaceGlobal("window", fakeWindow);
  replaceGlobal("document", fakeDocument);
  replaceGlobal("navigator", { doNotTrack: "0", globalPrivacyControl: false });
  replaceGlobal("fetch", (url: string, init?: RequestInit) => {
    consentRequests.push({ url, body: String(init?.body ?? "") });
    return Promise.resolve(new Response(null, { status: 204 }));
  });
  return {
    localStorage,
    sessionStorage,
    document: fakeDocument,
    intervals,
    timeouts,
    consentRequests,
    dispatchDocument(type: string) {
      for (const listener of Array.from(documentListeners.get(type) ?? [])) listener();
    },
    dispatchWindow(type: string) {
      for (const listener of Array.from(windowListeners.get(type) ?? [])) listener();
    },
    runIntervals() {
      for (const timer of Array.from(intervals.values())) timer.callback();
    },
    runTimeouts() {
      const pending = Array.from(timeouts.values());
      timeouts.clear();
      for (const timer of pending) timer.callback();
    },
  };
}

afterEach(() => {
  Date.now = originalDateNow;
  for (const [key, descriptor] of originalDescriptors) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete (globalThis as Record<string, unknown>)[key];
  }
});

test("marketing-site consent never silently becomes Studio product-usage consent", () => {
  installBrowser({ marketingGranted: true });
  assert.equal(readStudioAnalyticsPreference(), "unset");
});

test("explicit Studio consent syncs the server consent contract and remains host-local", async () => {
  const browser = installBrowser();
  assert.equal(await applyStudioAnalyticsPreference("granted"), "granted");
  assert.equal(browser.localStorage.getItem(studioPreferenceKey), "granted");
  assert.equal(browser.localStorage.getItem(studioPreferenceVersionKey), "1");
  assert.equal(browser.consentRequests.length, 1);
  assert.match(browser.consentRequests[0]!.url, /\/api\/v1\/analytics\/product-usage\/consent$/);
  assert.deepEqual(JSON.parse(browser.consentRequests[0]!.body), { status: "granted" });
});

test("Studio grant stays unset until server consent sync resolves", async () => {
  const browser = installBrowser();
  let resolveConsent: ((response: Response) => void) | undefined;
  replaceGlobal(
    "fetch",
    () =>
      new Promise<Response>((resolve) => {
        resolveConsent = resolve;
      }),
  );
  const pending = applyStudioAnalyticsPreference("granted");
  await Promise.resolve();
  assert.equal(browser.localStorage.getItem(studioPreferenceKey), null);
  assert.equal(readStudioAnalyticsPreference(), "unset");
  resolveConsent?.(new Response(null, { status: 204 }));
  await pending;
  assert.equal(browser.localStorage.getItem(studioPreferenceKey), "granted");
  assert.equal(readStudioAnalyticsPreference(), "granted");
});
test("Studio denial stops collection locally before server sync resolves", async () => {
  const browser = installBrowser({ studioPreference: "granted" });
  let resolveConsent: ((response: Response) => void) | undefined;
  replaceGlobal(
    "fetch",
    () =>
      new Promise<Response>((resolve) => {
        resolveConsent = resolve;
      }),
  );
  const collector = createProductUsageCollector({
    initialRouteKey: "live-studio",
    send: () => undefined,
  });
  assert.equal(browser.intervals.size, 1);
  const pending = applyStudioAnalyticsPreference("denied");
  assert.equal(browser.localStorage.getItem(studioPreferenceKey), "denied");
  assert.equal(readStudioAnalyticsPreference(), "denied");
  assert.equal(
    browser.intervals.size,
    0,
    "withdrawal must stop heartbeat before network completion",
  );
  resolveConsent?.(new Response(null, { status: 204 }));
  await pending;
  collector.destroy();
});

test("newer Studio denial wins when an older grant response resolves later", async () => {
  const browser = installBrowser();
  let resolveGrant: ((response: Response) => void) | undefined;
  replaceGlobal("fetch", (_url: string, init?: RequestInit) => {
    const status = JSON.parse(String(init?.body ?? "{}"))?.status;
    if (status === "granted")
      return new Promise<Response>((resolve) => {
        resolveGrant = resolve;
      });
    return Promise.resolve(new Response(null, { status: 204 }));
  });

  const olderGrant = applyStudioAnalyticsPreference("granted");
  await Promise.resolve();
  const newerDenial = applyStudioAnalyticsPreference("denied");
  await newerDenial;
  assert.equal(readStudioAnalyticsPreference(), "denied");

  resolveGrant?.(new Response(null, { status: 204 }));
  await olderGrant;
  assert.equal(browser.localStorage.getItem(studioPreferenceKey), "denied");
  assert.equal(readStudioAnalyticsPreference(), "denied");
});
test("cross-tab Studio denial wins over an older grant response and reasserts denial server-side", async () => {
  const browser = installBrowser();
  const statuses: string[] = [];
  let resolveGrant: ((response: Response) => void) | undefined;
  replaceGlobal("fetch", (_url: string, init?: RequestInit) => {
    const status = String(JSON.parse(String(init?.body ?? "{}"))?.status ?? "");
    statuses.push(status);
    if (status === "granted")
      return new Promise<Response>((resolve) => {
        resolveGrant = resolve;
      });
    return Promise.resolve(new Response(null, { status: 204 }));
  });

  const pendingGrant = applyStudioAnalyticsPreference("granted");
  await Promise.resolve();
  browser.localStorage.setItem(studioPreferenceMutationKey, "other-tab-denial");
  browser.localStorage.setItem(studioPreferenceIntentKey, "denied");
  browser.localStorage.setItem(studioPreferenceKey, "denied");
  browser.localStorage.setItem(studioPreferenceVersionKey, "1");
  browser.dispatchWindow("storage");

  resolveGrant?.(new Response(null, { status: 204 }));
  await pendingGrant;
  assert.equal(readStudioAnalyticsPreference(), "denied");
  assert.deepEqual(statuses, ["granted", "denied"]);
});

test("failed Studio grant preserves an earlier denial instead of clearing it", async () => {
  const browser = installBrowser({ studioPreference: "denied" });
  replaceGlobal("fetch", () => Promise.resolve(new Response(null, { status: 503 })));
  assert.equal(await applyStudioAnalyticsPreference("granted"), "denied");
  assert.equal(browser.localStorage.getItem(studioPreferenceKey), "denied");
  assert.equal(browser.localStorage.getItem(studioPreferenceVersionKey), "1");
});
test("granted visible Studio starts one session and one default 30s active heartbeat", async () => {
  const browser = installBrowser({ studioPreference: "granted" });
  const batches: ProductUsageEvent[][] = [];
  const collector = createProductUsageCollector({
    initialRouteKey: "live-studio",
    flushDelayMs: 1,
    send: async (events) => {
      batches.push(events);
    },
  });
  assert.equal(browser.intervals.size, 1);
  assert.equal(Array.from(browser.intervals.values())[0]?.delay, 30_000);
  browser.runIntervals();
  browser.runTimeouts();
  await Promise.resolve();
  const events = batches.flat();
  const start = events.find((event) => event.event_type === "session_start");
  const heartbeat = events.find((event) => event.event_type === "activity_heartbeat");
  assert.ok(start);
  assert.ok(heartbeat);
  assert.equal(start.session_id, heartbeat.session_id);
  assert.equal(start.route_key, "live-studio");
  for (const event of events) {
    assert.equal("user_id" in event, false);
    assert.equal("tenant_id" in event, false);
    assert.equal("workspace_id" in event, false);
  }
  collector.destroy();
});

test("hidden and idle Studio tabs stop heartbeat contribution and bounded interaction resumes it", async () => {
  let now = 1_000_000;
  Date.now = () => now;
  const browser = installBrowser({ studioPreference: "granted" });
  const batches: ProductUsageEvent[][] = [];
  const collector = createProductUsageCollector({
    initialRouteKey: "live-studio",
    heartbeatIntervalMs: 5_000,
    flushDelayMs: 1,
    send: async (events) => {
      batches.push(events);
    },
  });
  browser.runTimeouts();
  const initialCount = batches.flat().length;
  browser.runIntervals();
  browser.runTimeouts();
  const activeCount = batches.flat().length;
  assert.ok(activeCount > initialCount);

  browser.document.visibilityState = "hidden";
  browser.dispatchDocument("visibilitychange");
  assert.equal(browser.intervals.size, 0);
  browser.document.visibilityState = "visible";
  browser.dispatchDocument("visibilitychange");
  assert.equal(browser.intervals.size, 1);

  now += 61_000;
  browser.runIntervals();
  browser.runTimeouts();
  assert.equal(
    batches.flat().length,
    activeCount,
    "idle visible tab must not add usage heartbeats",
  );
  browser.dispatchDocument("pointerdown");
  browser.runIntervals();
  browser.runTimeouts();
  assert.ok(batches.flat().length > activeCount);
  collector.destroy();
});

test("route and feature dimensions are bounded identifiers and never arbitrary customer text", async () => {
  const browser = installBrowser({ studioPreference: "granted" });
  const batches: ProductUsageEvent[][] = [];
  const collector = createProductUsageCollector({
    initialRouteKey: "live-studio",
    flushDelayMs: 1,
    send: async (events) => {
      batches.push(events);
    },
  });
  collector.trackScreen("analytics");
  collector.trackScreen("/analytics?email=customer@example.com");
  collector.trackFeature("project_create", "live-studio");
  collector.trackFeature("customer@example.com", "live-studio");
  collector.trackFeature("live_prepare", "<script>alert(1)</script>");
  browser.runTimeouts();
  await Promise.resolve();
  const events = batches.flat();
  assert.ok(
    events.some((event) => event.event_type === "screen_view" && event.route_key === "analytics"),
  );
  assert.ok(
    events.some(
      (event) => event.event_type === "feature_use" && event.feature_key === "project_create",
    ),
  );
  const serialized = JSON.stringify(events);
  assert.doesNotMatch(serialized, /customer@example\.com|<script>|\?/);
  collector.destroy();
});

test("denied or privacy-blocked Studio preference produces no product requests", () => {
  const browser = installBrowser({ studioPreference: "denied" });
  const batches: ProductUsageEvent[][] = [];
  const collector = createProductUsageCollector({
    initialRouteKey: "live-studio",
    heartbeatIntervalMs: 5_000,
    flushDelayMs: 1,
    send: async (events) => {
      batches.push(events);
    },
  });
  browser.runIntervals();
  browser.runTimeouts();
  assert.equal(browser.intervals.size, 0);
  assert.equal(batches.length, 0);
  collector.trackScreen("analytics");
  browser.runTimeouts();
  assert.equal(batches.length, 0);
  collector.destroy();
});

test("MerchantApp wires the bounded project-create and live-prepare feature events", async () => {
  const source = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(source, /trackFeature\("project_create",\s*"stream"\)/);
  assert.match(source, /trackFeature\("project_create",\s*"live-studio"\)/);
  assert.match(source, /trackFeature\("live_prepare",\s*"live-studio"\)/);
});
test("Studio consent UI keeps an accessible change control after grant or denial", async () => {
  const source = await readFile(
    new URL("../src/components/StudioAnalyticsConsent.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(source, /if \(preference !== "unset"\) return null/);
  assert.match(source, /preference === "granted"/);
  assert.match(source, /Không cho phép/);
  assert.match(source, /Quyền riêng tư/i);
  assert.match(source, /Đang lưu…/i);
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(appSource, /mode="settings"/);
});
test("prompt and settings share MerchantApp consent state instead of separate local snapshots", async () => {
  const source = await readFile(
    new URL("../src/components/StudioAnalyticsConsent.tsx", import.meta.url),
    "utf8",
  );
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /useState\(readStudioAnalyticsPreference/);
  assert.match(source, /preference:\s*WebAnalyticsPreference/);
  assert.equal((appSource.match(/preference=\{analyticsPreference\}/g) ?? []).length, 2);
});
test("Studio consent UI states product timing and feature measurement without content capture", async () => {
  const source = await readFile(
    new URL("../src/components/StudioAnalyticsConsent.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /thời gian hoạt động/i);
  assert.match(source, /màn hình|tính năng/i);
  assert.match(source, /không.*nội dung/i);
  assert.match(source, /preference:\s*WebAnalyticsPreference/);
  assert.match(source, /applyStudioAnalyticsPreference/);
});

test("build flag defaults off even with a stored grant: no consent or product requests", async () => {
  const browser = installBrowser({ studioPreference: "granted" });
  assert.equal(await applyPreference("granted", "/api/v1"), "granted");
  assert.equal(await applyPreference("denied", "/api/v1"), "granted");
  const batches: ProductUsageEvent[][] = [];
  const collector = createCollector({
    initialRouteKey: "live-studio",
    send: (events) => {
      batches.push(events);
    },
  });
  collector.trackScreen("products");
  collector.trackFeature("project_create");
  browser.runTimeouts();
  browser.runIntervals();
  assert.deepEqual(browser.consentRequests, []);
  assert.deepEqual(batches, []);
  collector.destroy();
});
