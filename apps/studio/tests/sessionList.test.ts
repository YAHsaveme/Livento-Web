import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterSessions,
  liveReentry,
  parallelSessionWarning,
  sessionOptionLabel,
  sessionPageName,
} from "../src/features/session-list/model.ts";
import { sessionTime } from "../src/features/session-history/model.ts";
import type { StreamSession } from "../src/types.ts";

const base = { scheduled_start_at: "2026-10-23T12:30:00Z" } as StreamSession;
const make = (over: Partial<StreamSession>) => ({ ...base, ...over }) as StreamSession;

test("time label follows the status and never uses the placeholder planned start", () => {
  const draft = sessionTime({
    status: "draft",
    created_at: "2026-10-23T12:00:00Z",
    scheduled_start_at: base.scheduled_start_at,
  });
  assert.deepEqual([draft.label, draft.at], ["Tạo lúc", "2026-10-23T12:00:00Z"]);
  assert.equal(sessionTime({ status: "preparing", created_at: "c" }).label, "Chuẩn bị từ");
  assert.equal(sessionTime({ status: "live", started_at: "s" }).label, "Bắt đầu");
  const ended = sessionTime({ status: "ended", started_at: "s", ended_at: "e" });
  assert.deepEqual([ended.label, ended.at], ["Kết thúc", "e"]);
  const failed = sessionTime({ status: "failed", created_at: "c", scheduled_start_at: "plan" });
  assert.deepEqual([failed.label, failed.at], ["Không thể bắt đầu", "c"]);
  const api = sessionTime({ status: "ended", time_kind: "ended", display_at: "d", ended_at: "e" });
  assert.equal(api.at, "d");
});

test("list: live first, newest displayed time next, tabs and search", () => {
  const list = [
    make({
      id: "old",
      title: "Phiên cũ",
      status: "ended",
      actual_start_at: "2026-10-01T01:00:00Z",
      actual_end_at: "2026-10-01T02:00:00Z",
    }),
    make({ id: "bad", title: "Phiên lỗi", status: "failed", created_at: "2026-10-23T05:50:00Z" }),
    make({
      id: "live",
      title: "Đang phát",
      status: "live",
      actual_start_at: "2026-10-22T01:00:00Z",
    }),
    make({ id: "draft", title: "Nháp", status: "draft", created_at: "2026-10-20T01:00:00Z" }),
  ];
  assert.deepEqual(
    filterSessions(list, "all", "").map((s) => s.id),
    ["live", "bad", "draft", "old"],
  );
  assert.deepEqual(
    filterSessions(list, "ended", "").map((s) => s.id),
    ["bad", "old"],
  );
  assert.deepEqual(
    filterSessions(list, "active", "").map((s) => s.id),
    ["live", "draft"],
  );
  assert.deepEqual(
    filterSessions(list, "all", "phien loi").map((s) => s.id),
    ["bad"],
  );
});

const pageA = make({
  id: "sess-aaaa1111",
  title: "Phiên livestream 11/11",
  status: "live",
  platform: "facebook",
  platform_connection_id: "conn-a",
  platform_account_id: "page-a-9001",
  actual_start_at: "2026-11-11T07:05:00Z",
});
const pageB = make({
  id: "sess-bbbb2222",
  title: "Phiên livestream 11/11",
  status: "ready",
  platform: "facebook",
  platform_account_id: "page-b-7777",
  created_at: "2026-11-11T08:00:00Z",
});

test("page name comes from the connection, then the account id, else platform plus last 4", () => {
  const names = { "conn-a": "Cửa hàng A", "page-b-7777": "Cửa hàng B" };
  assert.equal(sessionPageName(pageA, names), "Cửa hàng A");
  assert.equal(sessionPageName(pageB, names), "Cửa hàng B");
  assert.equal(sessionPageName(pageB, {}), "Facebook ·7777");
  assert.equal(
    sessionPageName(make({ id: "xyz12345", platform: "facebook" }), {}),
    "Facebook ·2345",
  );
});

test("picker label tells two same-title sessions apart by status, page and time", () => {
  const names = { "conn-a": "Cửa hàng A", "page-b-7777": "Cửa hàng B" };
  const a = sessionOptionLabel(pageA, names);
  const b = sessionOptionLabel(pageB, names);
  assert.match(a, /^Đang live · Phiên livestream 11\/11 · Cửa hàng A · .*14:05/);
  assert.match(b, /^Sẵn sàng · Phiên livestream 11\/11 · Cửa hàng B · .*15:00/);
  assert.notEqual(a, b);
});

test("banner shows live sessions except the room on screen, and is capped", () => {
  assert.equal(liveReentry([pageB], ""), null);
  assert.equal(liveReentry([], ""), null);
  assert.deepEqual(
    liveReentry([pageA, pageB], "")?.sessions.map((s) => s.id),
    [pageA.id],
  );
  assert.equal(liveReentry([pageA, pageB], pageA.id), null);
  const live = (n: number) => make({ id: `l${n}`, status: n % 2 ? "paused" : "live" });
  const many = liveReentry([1, 2, 3, 4, 5].map(live), pageB.id);
  assert.deepEqual([many?.sessions.length, many?.hidden], [3, 2]);
  assert.equal(liveReentry([make({ id: "e", status: "ended" })], ""), null);
});

test("parallel warning appears only while another session is live and never names the target", () => {
  const names = { "conn-a": "Cửa hàng A" };
  assert.equal(parallelSessionWarning([pageB], names, "Tạo phiên mới"), null);
  assert.equal(parallelSessionWarning([pageA], names, "Chuẩn bị phiên này", pageA.id), null);
  assert.equal(
    parallelSessionWarning([pageA, pageB], names, "Tạo phiên mới"),
    "Đang có phiên live trên Cửa hàng A. Tạo phiên mới sẽ chạy song song và dùng chung số phút (trừ phút gấp đôi). Tiếp tục?",
  );
  assert.match(
    parallelSessionWarning([pageA, pageB], names, "Chuẩn bị phiên này", pageB.id) || "",
    /^Đang có phiên live trên Cửa hàng A\. Chuẩn bị phiên này sẽ/,
  );
});
