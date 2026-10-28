import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { workspaceCapabilities } from "../src/components/workspace/workspaceCapabilities.ts";

test("missing and unknown roles fail closed", () => {
  for (const role of [undefined, "", "root", "OWNER"])
    assert.equal(workspaceCapabilities(role).size, 0);
});

test("operator and moderator receive only their scoped writes plus checkout", () => {
  assert.deepEqual([...workspaceCapabilities("operator")].sort(), [
    "billing.checkout",
    "stream.liveOps",
  ]);
  assert.deepEqual([...workspaceCapabilities("moderator")].sort(), [
    "billing.checkout",
    "moderation.decide",
  ]);
  assert.deepEqual([...workspaceCapabilities("viewer")], ["billing.checkout"]);
  assert.ok(workspaceCapabilities("owner").has("aiHost.delete"));
  assert.ok(!workspaceCapabilities("admin").has("aiHost.delete"));
});

test("App scopes relay and product actions while preserving current live-follow integration", () => {
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /can\("platform.manage"\)[\s\S]{0,90}listCommentRelayGrants/);
  assert.match(app, /canManage=\{capabilities.has\("product.manage"\)\}/);
  assert.match(app, /liveFollowInstance/);
});
