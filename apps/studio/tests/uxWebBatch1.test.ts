import assert from "node:assert/strict";
import { test } from "node:test";
import {
  connectedPlatformCount,
  platformLiveReady,
} from "../src/components/platform/connectionSummary.ts";
import { actionSuccessMessage } from "../src/features/studio-actions/actionMessage.ts";
import type { PlatformIntegrationStatus } from "../src/types.ts";

test("connected accounts remain visible while Facebook awaits app review", () => {
  const facebook = {
    platform: { id: "facebook" },
    state: "requires_partner_approval",
    active_connection_count: 1,
    configured: true,
    partner_approved: false,
    live_control_available: false,
  } as PlatformIntegrationStatus;
  assert.equal(connectedPlatformCount([facebook]), 1);
  assert.equal(platformLiveReady(facebook), false);
  assert.equal(
    platformLiveReady({ ...facebook, partner_approved: true, live_control_available: true }),
    true,
  );
  assert.equal(connectedPlatformCount([{ ...facebook, active_connection_count: 0 }]), 0);
  assert.equal(
    platformLiveReady({
      ...facebook,
      active_connection_count: 0,
      partner_approved: true,
      live_control_available: true,
    }),
    false,
  );
});

test("only Facebook is presented as live-ready, even if an adapter reports other channels configured", () => {
  for (const id of ["facebook", "tiktok", "youtube", "tiki", "lazada"]) {
    const item = {
      platform: { id },
      active_connection_count: 1,
      configured: true,
      partner_approved: true,
      live_control_available: true,
    } as PlatformIntegrationStatus;
    assert.equal(platformLiveReady(item), id === "facebook");
  }
});

test("action notices distinguish going on air from ending and acknowledge only confirmed live state", () => {
  assert.equal(
    actionSuccessMessage("studio-go-live", "Phát trực tiếp", { status: "live" }),
    "Đã lên sóng",
  );
  assert.equal(
    actionSuccessMessage("studio-go-live", "Phát trực tiếp", { stream: { status: "live" } }),
    "Đã lên sóng",
  );
  assert.equal(
    actionSuccessMessage("studio-go-live", "Phát trực tiếp", { status: "ready" }),
    "Đã gửi yêu cầu lên sóng",
  );
  assert.equal(actionSuccessMessage("stream-stop", "Dừng"), "Đã gửi yêu cầu dừng");
  assert.equal(actionSuccessMessage("studio-cast-save", "Lưu"), "Đã lưu");
});

import { readdirSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("customer demo streams and their moderation rows consistently present Facebook", () => {
  // Read fixture arrays directly so this fast Node test does not load the bundled MP4 import.
  const source = readFileSync(new URL("../src/mockData.ts", import.meta.url), "utf8");
  const readFixture = (name: string) => {
    const match = source.match(
      new RegExp(`export const ${name}: \\w+\\[\\] = (\\[[\\s\\S]*?\\n\\]);`),
    );
    assert.ok(match, `${name} fixture must exist`);
    return runInNewContext(match[1], {
      defaultSessionID: "session-demo-live-001",
      defaultTenantID: "tenant-demo-001",
    });
  };
  const streams = readFixture("streams");
  assert.ok(streams.length > 0, "customer demo streams must exist");
  for (const stream of streams) {
    assert.equal(stream.platform, "facebook", stream.id);
    assert.match(stream.platform_account_id, /^fb-/, stream.id);
    assert.doesNotMatch(stream.title, /TikTok|YouTube|Tiki|Lazada|Shopee/i, stream.id);
  }
  assert.deepEqual(
    Array.from(streams, (stream) => stream.title),
    ["Facebook chăm sóc da buổi tối", "Facebook hỏi đáp sản phẩm"],
  );
  const sessionIDs = new Set(streams.map((stream) => stream.id));
  for (const item of readFixture("moderationItems")) {
    if (sessionIDs.has(item.session_id)) assert.equal(item.platform, "facebook", item.id);
  }
});

test("legal pages and brand no longer carry the old contact emails", () => {
  const dir = new URL("../public/legal/", import.meta.url);
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".html"))) {
    const html = readFileSync(new URL(file, dir), "utf8");
    assert.doesNotMatch(html, /anhnguyenphamnhat@gmail\.com|livento495/, file);
  }
});

import { addRealtimeEvent } from "../src/features/studio-actions/realtimeStore.ts";

test("realtime events survive A -> B -> A and merge by event_id", () => {
  const ev = (id: string) => ({ event_id: id, event_type: "x", tenant_id: "t", occurred_at: id });
  let all = addRealtimeEvent({}, "t|A", ev("1"));
  all = addRealtimeEvent(all, "t|B", ev("2"));
  all = addRealtimeEvent(all, "t|A", ev("1")); // resumed stream repeats an id
  all = addRealtimeEvent(all, "t|A", ev("3"));
  assert.deepEqual(
    all["t|A"].map((e) => e.event_id),
    ["3", "1"],
  );
  assert.deepEqual(
    all["t|B"].map((e) => e.event_id),
    ["2"],
  );
});
