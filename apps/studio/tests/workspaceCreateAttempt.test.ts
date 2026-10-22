import assert from "node:assert/strict";
import test from "node:test";
import { workspaceCreateAttempt } from "../src/customer/workspaceCreateAttempt.ts";

test("same name replays slug and idempotency key; new name starts a new attempt", () => {
  const first = workspaceCreateAttempt(null, " Cửa hàng A ");
  const retry = workspaceCreateAttempt(first, "Cửa hàng A");
  assert.equal(retry, first);
  const other = workspaceCreateAttempt(first, "Cửa hàng B");
  assert.notEqual(other.idempotencyKey, first.idempotencyKey);
  assert.notEqual(other.slug, first.slug);
});
