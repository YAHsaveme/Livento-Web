import assert from "node:assert/strict";
import { test } from "node:test";
import { createOrderTrackingApi } from "../src/api/orderTracking";

const body = () => ({
  closers: [],
  summary: { closings: 3, hidden: 1, distinct_people: 2, quantity_total: 5, hidden_rate: 0.3333 },
  truncated: false,
  retention_days: 90,
});

test("api: GET closers path and limit, DELETE per author and per session", async () => {
  const calls: Array<{ path: string; method?: string }> = [];
  const api = createOrderTrackingApi({
    request: async (path: string, o: { method?: string }) => {
      calls.push({ path, method: o.method });
      return o.method === "DELETE" ? { deleted: 2 } : body();
    },
  } as never);
  const out = await api.getOrderClosers("t 1", "s1", 200);
  assert.equal(out.summary.closings, 3);
  assert.equal(await api.deleteOrderClosers("t 1", "s1", "10/01"), 2);
  assert.equal(await api.deleteOrderClosers("t 1", "s1"), 2);
  const base = "/workspaces/t%201/ai-runtime/sessions/s1/order-tracking/closers";
  assert.deepEqual(calls, [
    { path: `${base}?limit=200`, method: undefined },
    { path: `${base}?author_id=10%2F01`, method: "DELETE" },
    { path: base, method: "DELETE" },
  ]);
});
