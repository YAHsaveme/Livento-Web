import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { withoutRemovedFacebookConnections } from "../src/features/facebook/connectionStatus.ts";
import type { PlatformOAuthConnection } from "../src/types.ts";

const connection: PlatformOAuthConnection = {
  id: "connection-a",
  tenant_id: "tenant-a",
  platform: "facebook",
  external_account_id: "700774849780685",
  account_name: "Livento",
  status: "active",
  created_at: "2026-10-28T04:00:00Z",
  updated_at: "2026-10-28T04:00:00Z",
};

test("a Facebook Page whose access was removed is not listed, other connections are", () => {
  const removed = { ...connection, id: "removed", status: "disconnected" };
  const expired = { ...connection, id: "expired", status: "expired" };
  const tiktokShop = { ...connection, id: "shop", platform: "tiktok_shop", status: "disconnected" };
  const kept = withoutRemovedFacebookConnections([connection, removed, expired, tiktokShop]);
  assert.deepEqual(
    kept.map((item) => item.id),
    ["connection-a", "expired", "shop"],
  );
});

test("the platform panel and the guided Page picker both drop removed Facebook Pages", () => {
  const panel = readFileSync("src/components/PlatformPanel.tsx", "utf8");
  const picker = readFileSync("src/components/studio/GuidedPlatformIdentity.tsx", "utf8");
  assert.equal(panel.split("withoutRemovedFacebookConnections(connections)").length - 1, 2);
  assert.match(picker, /!isRemovedFacebookConnection\(connection\)/);
});
