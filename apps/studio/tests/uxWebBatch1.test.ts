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
