import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CLOSERS_RETENTION_NOTE,
  canEraseCloser,
  canEraseClosers,
  closerName,
  closersSummaryText,
  closersTruncatedText,
  hiddenRateText,
  parseClosers,
  videoClock,
} from "../src/features/order-tracking/adapter.ts";

const row = (over: Record<string, unknown> = {}) => ({
  id: "c1",
  platform: "facebook",
  author_id: "1001",
  author_name: "Lan Anh",
  author_hidden: false,
  code: "A01",
  product_name: "Serum",
  quantity: 2,
  closed_at: "2026-11-18T03:04:05Z",
  comment_url: "https://www.facebook.com/p/1?comment_id=2",
  video_offset_seconds: 24,
  profile_url: "https://www.facebook.com/1001",
  ...over,
});
const body = (closers: unknown[] = [row()], over: Record<string, unknown> = {}) => ({
  closers,
  summary: { closings: 3, hidden: 1, distinct_people: 2, quantity_total: 5, hidden_rate: 0.3333 },
  truncated: false,
  retention_days: 90,
  read_at: "2026-11-18T03:05:00Z",
  ...over,
});

test("parses a known and a hidden commenter", () => {
  const hidden = row({
    id: "c2",
    author_id: null,
    author_name: null,
    author_hidden: true,
    profile_url: null,
  });
  const out = parseClosers(body([row(), hidden]));
  assert.equal(closerName(out.closers[0]), "Lan Anh");
  assert.equal(closerName(out.closers[1]), "Ẩn danh");
  assert.equal(canEraseCloser(out.closers[0]), true);
  assert.equal(canEraseCloser(out.closers[1]), false);
  assert.equal(out.closers[1].profile_url, null);
});

test("the video time is kept, formatted like the Facebook replay, and never fails the list", () => {
  const out = parseClosers(
    body([
      row(),
      row({ id: "c2", video_offset_seconds: null }),
      row({ id: "c3", video_offset_seconds: -1 }),
      row({ id: "c4", video_offset_seconds: 24.5 }),
      row({ id: "c5", video_offset_seconds: "24" }),
      row({ id: "c6", video_offset_seconds: undefined }),
    ]),
  );
  assert.deepEqual(
    out.closers.map((c) => c.video_offset_seconds),
    [24, null, null, null, null, null],
  );
  assert.equal(videoClock(0), "0:00");
  assert.equal(videoClock(24), "0:24");
  assert.equal(videoClock(605), "10:05");
  assert.equal(videoClock(3725), "1:02:05");
});

test("malformed answers are errors, never an empty list", () => {
  const cases: unknown[] = [
    undefined,
    body([row({ quantity: -1 })]),
    body([row({ closed_at: "yesterday" })]),
    body([row({ comment_url: "javascript:alert(1)" })]),
    body([row()], { summary: { closings: 1 } }),
    body([row()], { truncated: "no" }),
    body([row()], { summary: { ...body().summary, hidden_rate: 1.5 } }),
  ];
  for (const c of cases) assert.throws(() => parseClosers(c));
});

test("summary text and hidden rate", () => {
  assert.equal(hiddenRateText(0.3333), "33% ẩn danh");
  assert.equal(hiddenRateText(0), "0% ẩn danh");
  assert.equal(
    closersSummaryText(parseClosers(body()).summary),
    "3 dòng · 2+ người · 5 sản phẩm · 33% ẩn danh",
  );
  assert.equal(closersTruncatedText(200), "Chỉ hiện 200 người gần nhất");
  assert.match(CLOSERS_RETENTION_NOTE, /90 ngày; chỉ chủ shop và đội xem được$/);
});

test("only owner and admin can erase", () => {
  for (const r of ["owner", "admin"]) assert.equal(canEraseClosers(r), true);
  for (const r of ["operator", "viewer", "content", "member", "", undefined])
    assert.equal(canEraseClosers(r), false);
});

test("when every commenter is hidden the number of people is unknown, not zero", () => {
  const summary = { closings: 4, distinct_people: 0, quantity_total: 6, hidden_rate: 1 };
  assert.equal(
    closersSummaryText(summary as never),
    "4 dòng · chưa rõ số người · 6 sản phẩm · 100% ẩn danh",
  );
});
