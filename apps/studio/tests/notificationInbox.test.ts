import assert from "node:assert/strict";
import { test } from "node:test";
import { badgeText, inboxPage } from "../src/features/notifications/model.ts";

test("inbox keeps unknown counts distinct and rejects untrusted actions", () => {
  assert.equal(badgeText(null), "");
  assert.equal(badgeText(0), "");
  assert.equal(badgeText(105), "99+");
  const notification = {
    id: "00000000-0000-4000-8000-000000000001",
    kind: "session_ended",
    title: "Phiên đã kết thúc",
    plain_text: "Xem lịch sử",
    severity: "info",
    created_at: "2026-10-22T00:00:00Z",
    expires_at: "2027-01-20T00:00:00Z",
    read_at: null,
    action: { kind: "history", resource_id: null },
    data_origin: "operational",
    outcome: "",
  };
  const page = { items: [notification], next_cursor: "", unread_count: 1 };
  assert.deepEqual(inboxPage(page), page);
  for (const invalid of [
    { ...page, unread_count: null },
    { ...page, unread_count: -1 },
    {
      ...page,
      items: [{ ...notification, action: { kind: "https://evil.test", resource_id: null } }],
    },
    { ...page, items: [{ ...notification, read_at: "invalid" }] },
    { ...page, items: [{ ...notification, data_origin: "provider-delivered" }] },
    { ...page, items: [{ ...notification, outcome: undefined }] },
    { ...page, items: [{ ...notification, outcome: "invented" }] },
  ])
    assert.throws(() => inboxPage(invalid));
});
