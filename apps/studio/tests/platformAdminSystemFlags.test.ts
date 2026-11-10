import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSystemFlags } from "../src/features/platform-admin/systemFlagsApi.ts";

test("parseSystemFlags accepts a valid list", () => {
  const f = { key: "plans", label: "Quản lý gói", description: "d", enabled: true };
  assert.deepEqual(parseSystemFlags({ flags: [f], editable: false }), [f]);
});

test("parseSystemFlags rejects malformed data instead of guessing on/off", () => {
  assert.equal(parseSystemFlags(null), null);
  assert.equal(parseSystemFlags({ flags: "x" }), null);
  assert.equal(
    parseSystemFlags({ flags: [{ key: "a", label: "b", description: "c", enabled: "yes" }] }),
    null,
  );
});
