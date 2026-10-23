import assert from "node:assert/strict";
import { test } from "node:test";
import { filterSessions } from "../src/features/session-list/model.ts";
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
