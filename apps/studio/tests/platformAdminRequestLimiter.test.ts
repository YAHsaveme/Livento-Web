import assert from "node:assert/strict";
import test from "node:test";
import {
  createRequestLimiter,
  limitedFetch,
  retryAfterMs,
  routePriority,
} from "../src/features/platform-admin/requestLimiter.ts";

const res = (status: number, retry?: string) =>
  new Response("{}", { status, headers: retry ? { "Retry-After": retry } : {} });
const tick = () => new Promise((r) => setTimeout(r, 2));

test("never more than 3 in flight, and revenue/overview run before the rest of the queue", async () => {
  const limiter = createRequestLimiter(3);
  let inFlight = 0;
  let peak = 0;
  const order: string[] = [];
  const gates: Array<() => void> = [];
  const job = (name: string, priority: number) =>
    limitedFetch(
      priority,
      undefined,
      async () => {
        order.push(name);
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        await new Promise<void>((r) => gates.push(r));
        inFlight -= 1;
        return res(200);
      },
      limiter,
    );
  const all = [
    job("users", routePriority("users")),
    job("geo", routePriority("analytics/geography")),
    job("feedback", routePriority("feedback/summary")),
    job("audit", routePriority("audit/rows")),
    job("revenue", routePriority("revenue")),
    job("overview", routePriority("overview")),
  ];
  await tick();
  assert.equal(inFlight, 3);
  while (gates.length) {
    gates.shift()!();
    await tick();
  }
  await Promise.all(all);
  assert.equal(peak, 3);
  assert.deepEqual(order.slice(3, 5), ["revenue", "overview"]);
});

test("queued high priority work jumps ahead of queued low priority work", async () => {
  const limiter = createRequestLimiter(1);
  const order: string[] = [];
  const run = (name: string, p: number) =>
    limitedFetch(
      p,
      undefined,
      async () => {
        order.push(name);
        return res(200);
      },
      limiter,
    );
  await Promise.all([run("a", 2), run("b", 2), run("c", 0)]);
  assert.deepEqual(order, ["a", "c", "b"]);
});

test("429 is retried once after Retry-After, then succeeds", async () => {
  const waits: number[] = [];
  let calls = 0;
  const r = await limitedFetch(
    0,
    undefined,
    async () => (++calls === 1 ? res(429, "2") : res(200)),
    createRequestLimiter(3),
    async (ms) => void waits.push(ms),
  );
  assert.equal(r.status, 200);
  assert.deepEqual(waits, [2000]);
});

test("a second 429 is returned so the caller reports unavailable", async () => {
  let calls = 0;
  const r = await limitedFetch(
    0,
    undefined,
    async () => {
      calls += 1;
      return res(429);
    },
    createRequestLimiter(3),
    async () => {},
  );
  assert.equal(r.status, 429);
  assert.equal(calls, 2);
});

test("non-429 errors are not retried; Retry-After is capped", async () => {
  let calls = 0;
  const r = await limitedFetch(
    0,
    undefined,
    async () => {
      calls += 1;
      return res(503);
    },
    createRequestLimiter(3),
  );
  assert.equal(r.status, 503);
  assert.equal(calls, 1);
  assert.equal(retryAfterMs(res(429, "999")), 5000);
  assert.equal(retryAfterMs(res(429)), 1200);
});

test("an aborted queued request leaves the queue without blocking others", async () => {
  const limiter = createRequestLimiter(1);
  const hold = await limiter.acquire(0);
  const ctl = new AbortController();
  const waiting = limitedFetch(0, ctl.signal, async () => res(200), limiter);
  ctl.abort();
  await assert.rejects(waiting, { name: "AbortError" });
  hold();
  const again = await limiter.acquire(0);
  again();
});
