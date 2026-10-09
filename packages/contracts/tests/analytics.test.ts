import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  createWebAnalyticsCollector,
  type WebAnalyticsEvent,
} from "../src/analytics.ts";

const preferenceKey = "livento.analytics.preference";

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
  document: {
    visibilityState: "visible" | "hidden";
    referrer: string;
    addEventListener(type: string, listener: Listener): void;
    removeEventListener(type: string, listener: Listener): void;
  };
  requests: Array<{ url: string; body: string }>;
  beacons: Array<{ url: string; body: Blob }>;
  intervals: Map<number, TimerRecord>;
  timeouts: Map<number, TimerRecord>;
  dispatchDocument(type: string): void;
  runIntervals(): void;
  runTimeouts(): void;
}

const originalDescriptors = new Map<string, PropertyDescriptor | undefined>();
for (const key of ["window", "document", "navigator", "fetch"]) {
  originalDescriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
}

function replaceGlobal(key: string, value: unknown) {
  Object.defineProperty(globalThis, key, {
    configurable: true,
    writable: true,
    value,
  });
}

function installBrowser(preference: "granted" | "denied" | "unset" = "unset"): FakeBrowser {
  const localStorage = new MemoryStorage();
  const sessionStorage = new MemoryStorage();
  if (preference !== "unset") localStorage.setItem(preferenceKey, preference);

  const listeners = new Map<string, Set<Listener>>();
  const windowListeners = new Map<string, Set<Listener>>();
  const intervals = new Map<number, TimerRecord>();
  const timeouts = new Map<number, TimerRecord>();
  const requests: Array<{ url: string; body: string }> = [];
  const beacons: Array<{ url: string; body: Blob }> = [];
  let nextTimer = 1;

  const on = (registry: Map<string, Set<Listener>>, type: string, listener: Listener) => {
    const current = registry.get(type) ?? new Set<Listener>();
    current.add(listener);
    registry.set(type, current);
  };
  const off = (registry: Map<string, Set<Listener>>, type: string, listener: Listener) => {
    registry.get(type)?.delete(listener);
  };

  const fakeDocument = {
    visibilityState: "visible" as "visible" | "hidden",
    referrer: "https://source.example/article?campaign=private",
    addEventListener(type: string, listener: Listener) {
      on(listeners, type, listener);
    },
    removeEventListener(type: string, listener: Listener) {
      off(listeners, type, listener);
    },
  };

  const fakeWindow = {
    localStorage,
    sessionStorage,
    location: {
      pathname: "/bang-gia?token=never-store-this#secret",
      origin: "https://livento.invalid",
    },
    matchMedia() {
      return { matches: false };
    },
    addEventListener(type: string, listener: Listener) {
      on(windowListeners, type, listener);
    },
    removeEventListener(type: string, listener: Listener) {
      off(windowListeners, type, listener);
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
  replaceGlobal("navigator", {
    doNotTrack: "0",
    globalPrivacyControl: false,
    sendBeacon(url: string, body: Blob) {
      beacons.push({ url, body });
      return true;
    },
  });
  replaceGlobal("fetch", (url: string, init?: RequestInit) => {
    requests.push({ url, body: String(init?.body ?? "") });
    return Promise.resolve(new Response(null, { status: 204 }));
  });

  return {
    localStorage,
    sessionStorage,
    document: fakeDocument,
    requests,
    beacons,
    intervals,
    timeouts,
    dispatchDocument(type: string) {
      for (const listener of Array.from(listeners.get(type) ?? [])) listener();
    },
    runIntervals() {
      for (const timer of Array.from(intervals.values())) timer.callback();
    },
    runTimeouts() {
      const pending = Array.from(timeouts.entries());
      timeouts.clear();
      for (const [, timer] of pending) timer.callback();
    },
  };
}

afterEach(() => {
  for (const [key, descriptor] of originalDescriptors) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete (globalThis as Record<string, unknown>)[key];
  }
});

test("heartbeat is disabled until consent is granted", () => {
  const browser = installBrowser("unset");
  const collector = createWebAnalyticsCollector({ heartbeatIntervalMs: 1234, flushDelayMs: 1 });
  assert.equal(browser.intervals.size, 0);
  collector.trackPageView("/private?email=person@example.com");
  browser.runTimeouts();
  assert.equal(browser.requests.length, 0);
  collector.destroy();
});

test("visible granted collector uses one default 30s heartbeat and bounded payload", () => {
  const browser = installBrowser("granted");
  const collector = createWebAnalyticsCollector({ flushDelayMs: 1 });
  assert.equal(browser.intervals.size, 1);
  assert.equal(Array.from(browser.intervals.values())[0]?.delay, 30_000);

  collector.trackPageView("/san-pham?email=private@example.com#checkout");
  browser.runIntervals();
  browser.runTimeouts();

  assert.equal(browser.requests.length, 1);
  const body = browser.requests[0]!.body;
  assert.doesNotMatch(body, /private@example\.com|never-store-this|campaign=private|#secret/);
  const payload = JSON.parse(body) as { events: WebAnalyticsEvent[] };
  const page = payload.events.find((event) => event.event_type === "page_view");
  const heartbeat = payload.events.find((event) => event.event_type === "activity_heartbeat");
  assert.ok(page);
  assert.ok(heartbeat);
  assert.equal(page.path, "/san-pham");
  assert.equal(heartbeat.path, "/bang-gia");
  assert.equal(heartbeat.session_id, page.session_id);
  assert.equal(heartbeat.referrer_host, "source.example");
  assert.equal(heartbeat.target_key, undefined);
  collector.destroy();
});

test("hidden tabs stop heartbeat and visible tabs resume exactly one scheduler", () => {
  const browser = installBrowser("granted");
  const collector = createWebAnalyticsCollector({ heartbeatIntervalMs: 777, flushDelayMs: 1 });
  assert.equal(browser.intervals.size, 1);

  browser.document.visibilityState = "hidden";
  browser.dispatchDocument("visibilitychange");
  assert.equal(browser.intervals.size, 0);
  browser.runIntervals();

  browser.document.visibilityState = "visible";
  browser.dispatchDocument("visibilitychange");
  browser.dispatchDocument("visibilitychange");
  assert.equal(browser.intervals.size, 1);
  assert.equal(Array.from(browser.intervals.values())[0]?.delay, 777);

  collector.destroy();
  assert.equal(browser.intervals.size, 0);
});

test("revocation discards pending analytics so later re-grant cannot send stale payload", () => {
  const browser = installBrowser("granted");
  const collector = createWebAnalyticsCollector({ heartbeatIntervalMs: 500, flushDelayMs: 10_000 });
  collector.trackPageView("/before-revocation?token=secret");
  browser.runIntervals();
  assert.ok(browser.timeouts.size > 0);

  browser.localStorage.setItem(preferenceKey, "denied");
  collector.flush(false);
  assert.equal(browser.requests.length, 0);
  assert.equal(browser.intervals.size, 0);
  assert.equal(browser.timeouts.size, 0);

  browser.localStorage.setItem(preferenceKey, "granted");
  collector.flush(false);
  assert.equal(browser.requests.length, 0, "revoked queue must never survive a later re-grant");
  collector.destroy();
});

test("GPC blocks heartbeat and all queued sends even when local preference says granted", () => {
  const browser = installBrowser("granted");
  replaceGlobal("navigator", {
    doNotTrack: "0",
    globalPrivacyControl: true,
    sendBeacon() {
      throw new Error("blocked analytics must not beacon");
    },
  });
  const collector = createWebAnalyticsCollector({ heartbeatIntervalMs: 100, flushDelayMs: 1 });
  assert.equal(browser.intervals.size, 0);
  collector.trackPageView("/blocked?email=private@example.com");
  collector.flush(false);
  assert.equal(browser.requests.length, 0);
  collector.destroy();
});
