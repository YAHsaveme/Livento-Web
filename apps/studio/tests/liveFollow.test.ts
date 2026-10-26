import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createLiveFollow,
  extractFollowEvent,
  type LiveFollow,
} from "../src/features/live-follow/liveFollow.ts";
import {
  commentKeyFromPayload,
  commentLabel,
  positionView,
  quoteKeyPart,
} from "../src/features/live-follow/liveFollowCopy.ts";
import { splitUnits, verifiedUnitText } from "../src/features/live-follow/unitText.ts";
import { emitRealtimeFrame } from "../src/realtime/liventoRealtime.ts";
import type { MerchantPreparation, RealtimeEvent } from "../src/types.ts";

const T = "tenant-1";
const S = "session-1";

// ---- harness ------------------------------------------------------------------------------

function harness(options: { snapshots: unknown[] | (() => unknown) } = { snapshots: [] }) {
  let clock = 1_000_000;
  const timers: Array<{ at: number; fn: () => void; dead: boolean }> = [];
  let fetches = 0;
  const queue = Array.isArray(options.snapshots) ? [...options.snapshots] : null;
  const follow = createLiveFollow({
    now: () => clock,
    isVisible: () => true,
    schedule: (fn, ms) => {
      const timer = { at: clock + ms, fn, dead: false };
      timers.push(timer);
      return () => {
        timer.dead = true;
      };
    },
    fetchSnapshot: async () => {
      fetches += 1;
      const next = queue
        ? queue.length > 1
          ? queue.shift()
          : queue[0]
        : (options.snapshots as () => unknown)();
      if (next instanceof Error) throw next;
      return next;
    },
  });
  let notified = 0;
  follow.subscribe(() => (notified += 1));
  return {
    follow,
    get fetches() {
      return fetches;
    },
    get notified() {
      return notified;
    },
    async advance(ms: number) {
      const end = clock + ms;
      for (;;) {
        const due = timers
          .filter((timer) => !timer.dead && timer.at <= end)
          .sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        due.dead = true;
        clock = Math.max(clock, due.at);
        due.fn();
        await flush();
      }
      clock = end;
    },
  };
}

const flush = async () => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

function snapshot(extra: Record<string, unknown> = {}) {
  return {
    schema_version: 1,
    enabled: true,
    tenant_id: T,
    business_session_id: S,
    runtime_session_id: "rt-1",
    generation: "g1",
    stream_epoch: "e1",
    watermark: 10,
    dropped_events: 0,
    position: null,
    comments: [],
    turns: [],
    ...extra,
  };
}

let seq = 10;
function fact(
  type: string,
  body: Record<string, unknown>,
  overrides: Record<string, unknown> = {},
) {
  seq += 1;
  return {
    type: `live_follow.${type}`,
    turn_kind: "qa",
    schema_version: 1,
    source_event_id: `evt-${seq}`,
    follow_sequence: seq,
    stream_epoch: "e1",
    generation: "g1",
    tenant_id: T,
    business_session_id: S,
    ...body,
    ...overrides,
  };
}

function wrap(
  inner: Record<string, unknown>,
  overrides: Partial<RealtimeEvent> = {},
): RealtimeEvent {
  return {
    event_id: `bus-${String(inner.source_event_id)}`,
    event_type: "ai.runtime.control.event",
    tenant_id: T,
    session_id: S,
    occurred_at: "2026-10-25T10:00:00Z",
    payload: { event: inner },
    ...overrides,
  };
}

const assign = (id: string, key: string) =>
  fact("comment.cluster_assigned", {
    membership_revision: 1,
    changes: [{ comment_id: id, event_id: `ev-${id}`, comment_key: key, change: "assigned" }],
  });

async function ready(snapshots: unknown[] = [snapshot()]) {
  seq = 10;
  const h = harness({ snapshots });
  h.follow.reset({ tenantID: T, sessionID: S });
  await flush();
  return h;
}

const text = (follow: LiveFollow, key: string) => follow.labelFor(key)?.text;

// ---- comment key --------------------------------------------------------------------------

test("comment key escapes exactly like Python quote(x, safe='')", () => {
  assert.equal(
    quoteKeyPart("a b/é!'()*~_.-%#?&=+@:;,$[]{}|\\^`<>\""),
    "a%20b%2F%C3%A9%21%27%28%29%2A~_.-%25%23%3F%26%3D%2B%40%3A%3B%2C%24%5B%5D%7B%7D%7C%5C%5E%60%3C%3E%22",
  );
  assert.equal(quoteKeyPart("日本語😀"), "%E6%97%A5%E6%9C%AC%E8%AA%9E%F0%9F%98%80");
  assert.equal(quoteKeyPart("msg_1.2-3~x"), "msg_1.2-3~x");
});

test("comment key is built from the four chat payload parts, or not at all", () => {
  const payload = {
    platform: "facebook",
    platform_account_id: "acc 1",
    platform_message_id: "m(1)!",
    metadata: { external_session_id: "live/9" },
  };
  assert.equal(commentKeyFromPayload(payload), "facebook/acc%201/live%2F9/m%281%29%21");
  assert.equal(commentKeyFromPayload({ ...payload, platform_message_id: "" }), null);
  assert.equal(commentKeyFromPayload({ ...payload, metadata: {} }), null);
  assert.equal(commentKeyFromPayload({ ...payload, platform: undefined }), null);
  assert.equal(commentKeyFromPayload(undefined), null);
});

test("account id may come from metadata", () => {
  const payload = {
    platform: "facebook",
    platform_message_id: "m1",
    metadata: { external_session_id: "l", platform_account_id: "a" },
  };
  assert.equal(commentKeyFromPayload(payload), "facebook/a/l/m1");
});

// ---- labels -------------------------------------------------------------------------------

test("labels follow the agreed copy", () => {
  assert.equal(commentLabel({ state: "pending" }).text, "Đang chờ AI");
  assert.equal(commentLabel({ state: "selected" }).text, "AI đang chuẩn bị trả lời chung");
  assert.equal(
    commentLabel({ state: "selected", speakingNow: true }).text,
    "AI đang trả lời chung",
  );
  const answered = commentLabel({
    state: "answered",
    responseKind: "answer",
    memberCount: 3,
    topic: "price",
  });
  assert.equal(answered.text, "AI đã trả lời chung");
  assert.equal(
    answered.detail,
    "Cùng 3 bình luận về giá · Có thể xuất hiện trên Facebook muộn hơn",
  );
  assert.equal(
    commentLabel({ state: "answered", responseKind: "answer", memberCount: 1 }).text,
    "AI đã phản hồi",
  );
  assert.equal(
    commentLabel({ state: "answered", responseKind: "deflection", memberCount: 4 }).text,
    "AI đã phản hồi · Chưa đủ thông tin",
  );
  assert.equal(
    commentLabel({ state: "skipped", final: true, reason: "expired" }).text,
    "Không trả lời · Đã quá hạn",
  );
  assert.equal(
    commentLabel({ state: "skipped", final: true, reason: "safety_filtered" }).text,
    "Đã lọc · Nội dung không phù hợp",
  );
  assert.equal(commentLabel({ state: "incomplete" }).text, "Trả lời chưa hoàn tất");
});

test("comments the Runtime skips on purpose get their own label, not Chưa xác nhận", () => {
  const skipped = (reason: string) => commentLabel({ state: "skipped", final: true, reason });
  assert.equal(skipped("not_answerable_non_commerce").text, "Không trả lời · Câu hỏi ngoài lề");
  assert.equal(skipped("non_question").text, "Không trả lời · Không phải câu hỏi");
  assert.equal(
    skipped("deflection_rate_limited").text,
    "Không trả lời · Vừa phản hồi câu tương tự",
  );
  assert.equal(skipped("avatar_not_ready").text, "Không trả lời · Avatar chưa sẵn sàng");
  assert.equal(skipped("not_answerable_non_commerce").tone, "skip");
});

test("a skip that is not final never says Không trả lời; unknown codes are unconfirmed", () => {
  assert.equal(
    commentLabel({ state: "skipped", final: false, reason: "expired" }).text,
    "Đang chờ AI",
  );
  assert.equal(
    commentLabel({ state: "skipped", final: true, reason: "weird" }).text,
    "Chưa xác nhận",
  );
  assert.equal(commentLabel({ state: "deferred", reason: "weird" }).text, "Đang chờ AI");
});

// ---- controller: enable / hide ------------------------------------------------------------

test("enabled:false hides everything and makes no state", async () => {
  const h = await ready([{ schema_version: 1, enabled: false, reason: "not_attached" }]);
  assert.equal(h.follow.getView().visible, false);
  assert.equal(h.follow.labelFor("k"), null);
});

test("a failing snapshot hides the feature without throwing", async () => {
  const h = await ready([new Error("boom")]);
  assert.equal(h.follow.getView().visible, false);
  assert.equal(h.follow.labelFor("k"), null);
});

test("a ready feature with no fact for a comment says Chưa xác nhận", async () => {
  const h = await ready();
  assert.equal(h.follow.getView().visible, true);
  assert.equal(text(h.follow, "facebook/a/l/unknown"), "Chưa xác nhận");
  assert.equal(h.follow.labelFor(undefined)?.text, "Chưa xác nhận");
});

test("live_follow events are recognised in both topic shapes", () => {
  const inner = fact("position.updated", { position: {} });
  assert.ok(extractFollowEvent(wrap(inner)));
  assert.ok(extractFollowEvent({ ...wrap(inner), payload: inner }));
  assert.equal(extractFollowEvent({ ...wrap(inner), payload: { event: { type: "other" } } }), null);
});

// ---- answered join ------------------------------------------------------------------------

const completedTurn = (extra: Record<string, unknown> = {}) => ({
  turn_id: "t1",
  turn_kind: "qa",
  status: "completed",
  member_count: 1,
  member_ids: ["c1"],
  member_ids_truncated: false,
  response_kind: "deflection",
  ...extra,
});
test("social labels describe completed replies and explicit limits", () => {
  assert.equal(
    commentLabel({ state: "answered", responseKind: "chitchat" }).text,
    "Đã đáp xã giao",
  );
  for (const reason of [
    "social_cooldown",
    "social_capacity",
    "social_expired",
    "social_disabled",
    "social_unrecognized",
  ])
    assert.notEqual(commentLabel({ state: "skipped", final: true, reason }).text, "Chưa xác nhận");
  assert.equal(
    positionView({ phase: "answering_comment", turn_kind: "chitchat" })?.headline,
    "Đang đáp xã giao",
  );
});

test("social completion retains the same membership verification as product QA", async () => {
  for (const [kind, response, hash, expected] of [
    ["chitchat", "chitchat", await sha("2:c1"), "Đã đáp xã giao"],
    ["chitchat", "answer", await sha("2:c1"), "Chưa xác nhận"],
    ["qa", "chitchat", await sha("2:c1"), "Chưa xác nhận"],
    ["chitchat", "chitchat", "0".repeat(64), "Chưa xác nhận"],
  ]) {
    const h = await ready([
      snapshot({
        comments: [
          { comment_id: "c1", comment_key: "k1", state: "answered", turn_id: "t1", final: true },
        ],
        turns: [
          completedTurn({ turn_kind: kind, response_kind: response, member_ids_sha256: hash }),
        ],
      }),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(text(h.follow, "k1"), expected);
    h.follow.dispose();
  }
});

const answeredRow = {
  comment_id: "c1",
  comment_key: "k1",
  state: "answered",
  turn_id: "t1",
  final: true,
};

for (const [name, turns] of Object.entries({
  missing: [],
  wrongMember: [completedTurn({ member_ids: ["other"] })],
  wrongCount: [completedTurn({ member_count: 2 })],
  duplicateMember: [completedTurn({ member_ids: ["c1", "c1"], member_count: 2 })],
  script: [completedTurn({ turn_kind: "script" })],
  selected: [completedTurn({ status: "selected" })],
  badHash: [completedTurn({ member_ids_sha256: "0".repeat(64) })],
  missingMetadata: [completedTurn({ response_kind: undefined })],
})) {
  test(`snapshot answered waits for evidence: ${name}`, async () => {
    const h = await ready([snapshot({ comments: [answeredRow], turns })]);
    assert.equal(text(h.follow, "k1"), "Chưa xác nhận");
    h.follow.dispose();
  });
}

test("snapshot answer joins a later turn-only snapshot and keeps deflection final", async () => {
  const h = await ready([
    snapshot({ comments: [answeredRow] }),
    snapshot({ watermark: 11, turns: [completedTurn()] }),
    snapshot({ watermark: 12, comments: [answeredRow], turns: [] }),
  ]);
  assert.equal(text(h.follow, "k1"), "Chưa xác nhận");
  h.follow.resync();
  await h.advance(3_000);
  assert.equal(h.follow.getView().visible, true);
  assert.equal(text(h.follow, "k1"), "AI đã phản hồi · Chưa đủ thông tin");
  h.follow.resync();
  await h.advance(3_000);
  assert.equal(text(h.follow, "k1"), "AI đã phản hồi · Chưa đủ thông tin");
});

test("valid hashed membership joins by comment key and verifies Python Unicode lengths", async () => {
  const key = "facebook/a/l/😀";
  const hash = await sha(`${Array.from(key).length}:${key}`);
  const h = await ready([
    snapshot({
      comments: [answeredRow],
      turns: [completedTurn({ member_ids: [key], member_ids_sha256: hash })],
    }),
  ]);
  assert.equal(text(h.follow, "k1"), "Chưa xác nhận", "wrong key never joins");
  h.follow.ingest(wrap(assign("c1", key)));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(text(h.follow, key), "AI đã phản hồi · Chưa đủ thông tin");
});

test("missing response metadata is supplemented by a later snapshot without comment rows", async () => {
  const h = await ready([
    snapshot({ comments: [answeredRow], turns: [completedTurn({ response_kind: undefined })] }),
    snapshot({ watermark: 11, turns: [completedTurn()] }),
  ]);
  assert.equal(text(h.follow, "k1"), "Chưa xác nhận");
  await h.advance(3_000);
  assert.equal(text(h.follow, "k1"), "AI đã phản hồi · Chưa đủ thông tin");
});

test("SSE selection supplements a snapshot completed turn with missing members", async () => {
  const h = await ready([
    snapshot({ comments: [answeredRow], turns: [completedTurn({ member_ids: [] })] }),
  ]);
  assert.equal(text(h.follow, "k1"), "Chưa xác nhận");
  h.follow.ingest(
    wrap(
      fact("cluster.turn_selected", {
        turn_id: "t1",
        member_ids: ["c1"],
        member_count: 1,
      }),
    ),
  );
  assert.equal(text(h.follow, "k1"), "AI đã phản hồi · Chưa đủ thông tin");
});

test("SSE hash mismatch waits, then a matching snapshot proves membership", async () => {
  const hash = await sha("2:c1");
  const h = await ready([
    snapshot({ comments: [answeredRow] }),
    snapshot({ watermark: 12, turns: [completedTurn({ member_ids_sha256: hash })] }),
  ]);
  h.follow.ingest(wrap(fact("cluster.turn_selected", completedTurn({ member_ids_sha256: hash }))));
  h.follow.ingest(
    wrap(
      fact("turn.completed", {
        turn_id: "t1",
        response_kind: "deflection",
        member_ids_sha256: "wrong",
      }),
    ),
  );
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(text(h.follow, "k1"), "Chưa xác nhận");
  await h.advance(3_000);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(text(h.follow, "k1"), "AI đã phản hồi · Chưa đủ thông tin");
});

test("SSE completion checks the same count and manifest as snapshot", async () => {
  for (const terminal of [{ member_count: 2 }, { member_ids_sha256: "wrong" }]) {
    const h = await ready([snapshot({ comments: [answeredRow] })]);
    h.follow.ingest(wrap(fact("cluster.turn_selected", completedTurn({ status: undefined }))));
    h.follow.ingest(
      wrap(fact("turn.completed", { turn_id: "t1", response_kind: "answer", ...terminal })),
    );
    assert.equal(text(h.follow, "k1"), "Chưa xác nhận");
    h.follow.dispose();
  }
});

test("detach hides UI but preserves only finals across a new runtime generation", async () => {
  const h = await ready([
    snapshot({
      comments: [
        answeredRow,
        {
          comment_id: "s",
          comment_key: "ks",
          state: "skipped",
          final: true,
          reason_code: "expired",
        },
        {
          comment_id: "f",
          comment_key: "kf",
          state: "skipped",
          final: true,
          reason_code: "safety_filtered",
        },
        { comment_id: "p", comment_key: "kp", state: "pending" },
      ],
      turns: [completedTurn()],
    }),
    { enabled: false, reason: "not_attached" },
    snapshot({ stream_epoch: "e2", generation: "g2", watermark: 0 }),
  ]);
  h.follow.resync();
  await h.advance(3_000);
  assert.equal(h.follow.getView().visible, false);
  assert.equal(h.follow.labelFor("k1"), null);
  h.follow.resync();
  await h.advance(3_000);
  assert.equal(h.follow.getView().visible, true);
  assert.equal(text(h.follow, "k1"), "AI đã phản hồi · Chưa đủ thông tin");
  assert.equal(text(h.follow, "ks"), "Không trả lời · Đã quá hạn");
  assert.equal(text(h.follow, "kf"), "Đã lọc · Nội dung không phù hợp");
  assert.equal(text(h.follow, "kp"), "Chưa xác nhận");
  h.follow.ingest(
    wrap(
      fact(
        "comment.cluster_assigned",
        {
          changes: [{ comment_id: "c1", comment_key: "new-key", change: "assigned" }],
        },
        { stream_epoch: "e2", generation: "g2", follow_sequence: 1 },
      ),
    ),
  );
  assert.equal(
    text(h.follow, "new-key"),
    "Đang chờ AI",
    "reused runtime ids do not inherit old finals",
  );
  assert.equal(text(h.follow, "k1"), "AI đã phản hồi · Chưa đủ thông tin");
  h.follow.reset({ tenantID: "other", sessionID: S });
  await flush();
  assert.equal(text(h.follow, "k1"), "Chưa xác nhận");
});

test("only members of the selected turn become answered, not later comments", async () => {
  const h = await ready();
  const f = h.follow;
  f.ingest(wrap(assign("c1", "k1")));
  f.ingest(wrap(assign("c2", "k2")));
  f.ingest(
    wrap(
      fact("cluster.turn_selected", {
        turn_id: "t1",
        turn_kind: "qa",
        topic_code: "price",
        member_count: 2,
        member_ids: ["c1", "c2"],
        member_ids_truncated: false,
      }),
    ),
  );
  assert.equal(text(f, "k1"), "AI đang chuẩn bị trả lời chung");
  f.ingest(wrap(assign("c3", "k3")));
  f.ingest(
    wrap(
      fact("turn.completed", {
        turn_id: "t1",
        turn_kind: "qa",
        response_kind: "answer",
        topic_code: "price",
      }),
    ),
  );
  assert.equal(text(f, "k1"), "AI đã trả lời chung");
  assert.match(f.labelFor("k2")?.detail ?? "", /Cùng 2 bình luận về giá/);
  assert.equal(text(f, "k3"), "Đang chờ AI");
});

test("selected, speaking and media_started are not an answer", async () => {
  const h = await ready();
  const f = h.follow;
  f.ingest(wrap(assign("c1", "k1")));
  f.ingest(
    wrap(fact("cluster.turn_selected", { turn_id: "t1", member_count: 1, member_ids: ["c1"] })),
  );
  f.ingest(
    wrap(
      fact("position.updated", {
        position: {
          phase: "answering_comment",
          turn_id: "t1",
          topic_code: "price",
          media_started: true,
          script_cursor: { next_unit_index: 2, unit_count: 5 },
        },
      }),
    ),
  );
  assert.equal(text(f, "k1"), "AI đang trả lời chung");
});

test("deflection completed says Chưa đủ thông tin", async () => {
  const h = await ready();
  const f = h.follow;
  f.ingest(wrap(assign("c1", "k1")));
  f.ingest(
    wrap(fact("cluster.turn_selected", { turn_id: "t1", member_count: 1, member_ids: ["c1"] })),
  );
  f.ingest(wrap(fact("turn.completed", { turn_id: "t1", response_kind: "deflection" })));
  assert.equal(text(f, "k1"), "AI đã phản hồi · Chưa đủ thông tin");
});

test("a completion that arrives before its selection waits, then joins", async () => {
  const h = await ready();
  const f = h.follow;
  f.ingest(wrap(assign("c1", "k1")));
  f.ingest(wrap(fact("turn.completed", { turn_id: "t1", response_kind: "answer" })));
  assert.equal(text(f, "k1"), "Đang chờ AI");
  f.ingest(
    wrap(fact("cluster.turn_selected", { turn_id: "t1", member_count: 1, member_ids: ["c1"] })),
  );
  assert.equal(text(f, "k1"), "AI đã phản hồi");
});

test("a cancelled turn is unfinished, and a final answer is never taken back", async () => {
  const h = await ready();
  const f = h.follow;
  f.ingest(wrap(assign("c1", "k1")));
  f.ingest(wrap(assign("c2", "k2")));
  f.ingest(
    wrap(fact("cluster.turn_selected", { turn_id: "t1", member_count: 1, member_ids: ["c1"] })),
  );
  f.ingest(wrap(fact("turn.cancelled", { turn_id: "t1", reason_code: "interrupt" })));
  assert.equal(text(f, "k1"), "Trả lời chưa hoàn tất");
  f.ingest(
    wrap(fact("cluster.turn_selected", { turn_id: "t2", member_count: 1, member_ids: ["c2"] })),
  );
  f.ingest(wrap(fact("turn.completed", { turn_id: "t2", response_kind: "answer" })));
  f.ingest(
    wrap(fact("comment.skipped", { comment_ids: ["c2"], reason_code: "expired", final: true })),
  );
  assert.equal(text(f, "k2"), "AI đã phản hồi");
});

// ---- skipped vs deferred ------------------------------------------------------------------

test("deferred keeps waiting; final skipped says why; non-final skipped keeps waiting", async () => {
  const h = await ready();
  const f = h.follow;
  for (const [id, key] of [
    ["c1", "k1"],
    ["c2", "k2"],
    ["c3", "k3"],
  ])
    f.ingest(wrap(assign(id, key)));
  f.ingest(
    wrap(
      fact("comment.deferred", {
        comment_ids: ["c1"],
        reason_code: "topic_recently_answered",
        final: false,
      }),
    ),
  );
  f.ingest(
    wrap(
      fact("comment.skipped", { comment_ids: ["c2"], reason_code: "non_actionable", final: true }),
    ),
  );
  f.ingest(
    wrap(fact("comment.skipped", { comment_ids: ["c3"], reason_code: "expired", final: false })),
  );
  assert.equal(text(f, "k1"), "Đang chờ AI · Chủ đề vừa được trả lời");
  assert.equal(text(f, "k2"), "Không trả lời · Không phù hợp chủ đề");
  assert.equal(text(f, "k3"), "Đang chờ AI");
});

test("an unknown reason on a final skip is Chưa xác nhận, never invented", async () => {
  const h = await ready();
  h.follow.ingest(wrap(assign("c1", "k1")));
  h.follow.ingest(
    wrap(fact("comment.skipped", { comment_ids: ["c1"], reason_code: "made_up", final: true })),
  );
  assert.equal(text(h.follow, "k1"), "Chưa xác nhận");
});

// ---- idempotence, gaps, epochs ------------------------------------------------------------

test("the same source_event_id is applied once", async () => {
  const h = await ready();
  const event = wrap(assign("c1", "k1"));
  h.follow.ingest(event);
  h.follow.ingest({ ...event, event_id: "bus-other" });
  assert.equal(text(h.follow, "k1"), "Đang chờ AI");
});

test("a sequence gap re-reads the snapshot (throttled to one per 3 s)", async () => {
  const h = await ready();
  assert.equal(h.fetches, 1);
  h.follow.ingest(wrap(assign("c1", "k1"), {}));
  const skipped = fact("comment.cluster_assigned", { changes: [] }, { follow_sequence: seq + 5 });
  h.follow.ingest(wrap(skipped));
  h.follow.ingest(wrap({ ...skipped, source_event_id: "x2", follow_sequence: seq + 9 }));
  await h.advance(2_000);
  assert.equal(h.fetches, 1, "not before the 3 s floor");
  await h.advance(1_500);
  assert.equal(h.fetches, 2, "exactly one reload for both gap events");
});

test("a new stream_epoch re-reads and keeps only final outcomes", async () => {
  const h = await ready([
    snapshot(),
    snapshot({ stream_epoch: "e2", watermark: 0, generation: "g1" }),
  ]);
  const f = h.follow;
  f.ingest(wrap(assign("c1", "k1")));
  f.ingest(wrap(assign("c2", "k2")));
  f.ingest(
    wrap(fact("cluster.turn_selected", { turn_id: "t1", member_count: 1, member_ids: ["c1"] })),
  );
  f.ingest(wrap(fact("turn.completed", { turn_id: "t1", response_kind: "answer" })));
  f.ingest(wrap(fact("comment.cluster_assigned", { changes: [] }, { stream_epoch: "e2" })));
  await h.advance(3_100);
  assert.equal(h.fetches, 2);
  assert.equal(text(f, "k1"), "AI đã phản hồi", "final outcome kept");
  assert.equal(text(f, "k2"), "Chưa xác nhận", "non-final state dropped with the old run");
});

test("snapshot state is applied, then only newer events", async () => {
  seq = 10;
  const h = await ready([
    snapshot({
      watermark: 20,
      comments: [
        { comment_id: "c1", comment_key: "k1", state: "answered", turn_id: "t1", final: true },
        {
          comment_id: "c2",
          comment_key: "k2",
          state: "skipped",
          reason_code: "expired",
          final: true,
        },
        { comment_id: "c3", comment_key: "k3", state: "deferred", reason_code: "x", final: false },
      ],
      turns: [
        {
          turn_id: "t1",
          turn_kind: "qa",
          status: "completed",
          topic_code: "shipping",
          member_count: 2,
          member_ids: ["c1", "x"],
          response_kind: "answer",
        },
      ],
    }),
  ]);
  const f = h.follow;
  assert.equal(text(f, "k1"), "AI đã trả lời chung");
  assert.match(f.labelFor("k1")?.detail ?? "", /giao hàng/);
  assert.equal(text(f, "k2"), "Không trả lời · Đã quá hạn");
  assert.equal(text(f, "k3"), "Đang chờ AI");
  // An older event (seq 12 <= watermark) changes nothing; seq 21 applies.
  f.ingest(
    wrap(
      fact(
        "comment.skipped",
        { comment_ids: ["c3"], reason_code: "expired", final: true },
        { follow_sequence: 12, source_event_id: "old" },
      ),
    ),
  );
  assert.equal(text(f, "k3"), "Đang chờ AI");
  f.ingest(
    wrap(
      fact(
        "comment.skipped",
        { comment_ids: ["c3"], reason_code: "expired", final: true },
        { follow_sequence: 21, source_event_id: "new" },
      ),
    ),
  );
  assert.equal(text(f, "k3"), "Không trả lời · Đã quá hạn");
});

test("events that arrive while the first snapshot loads are applied after it", async () => {
  seq = 10;
  const h = harness({ snapshots: [snapshot()] });
  h.follow.reset({ tenantID: T, sessionID: S });
  h.follow.ingest(wrap(assign("c1", "k1")));
  await flush();
  assert.equal(text(h.follow, "k1"), "Đang chờ AI");
});

test("events for another tenant or session never reach the state", async () => {
  const h = await ready();
  h.follow.ingest(wrap(assign("c1", "k1"), { tenant_id: "other" }));
  h.follow.ingest(wrap(assign("c1", "k1"), { session_id: "other" }));
  assert.equal(text(h.follow, "k1"), "Chưa xác nhận");
});

test("switching session resets cleanly and ignores the old session's answer", async () => {
  const h = await ready();
  h.follow.ingest(wrap(assign("c1", "k1")));
  assert.equal(text(h.follow, "k1"), "Đang chờ AI");
  h.follow.reset({ tenantID: T, sessionID: "session-2" });
  assert.equal(h.follow.getView().visible, false);
  assert.equal(h.follow.labelFor("k1"), null);
  await flush();
  assert.equal(text(h.follow, "k1"), "Chưa xác nhận", "old session's comment is not carried over");
  h.follow.reset(null);
  assert.equal(h.follow.labelFor("k1"), null);
});

test("a slow snapshot from the old session cannot overwrite the new one", async () => {
  seq = 10;
  let release: (value: unknown) => void = () => undefined;
  let calls = 0;
  const follow = createLiveFollow({
    now: () => 1,
    schedule: () => () => undefined,
    isVisible: () => true,
    fetchSnapshot: () => {
      calls += 1;
      return calls === 1
        ? new Promise((resolve) => (release = resolve))
        : Promise.resolve(
            snapshot({ comments: [{ comment_id: "n", comment_key: "kn", state: "pending" }] }),
          );
    },
  });
  follow.reset({ tenantID: T, sessionID: "old" });
  follow.reset({ tenantID: T, sessionID: "new" });
  await flush();
  release(snapshot({ comments: [{ comment_id: "o", comment_key: "ko", state: "pending" }] }));
  await flush();
  assert.equal(follow.labelFor("kn")?.text, "Đang chờ AI");
  assert.equal(follow.labelFor("ko")?.text, "Chưa xác nhận");
});

test("a generation change re-reads instead of applying", async () => {
  const h = await ready();
  h.follow.ingest(wrap(assign("c1", "k1"), {}));
  h.follow.ingest(wrap(fact("comment.cluster_assigned", { changes: [] }, { generation: "g2" })));
  await h.advance(3_100);
  assert.equal(h.fetches, 2);
});

test("a snapshot error backs off instead of looping", async () => {
  const h = await ready([new Error("x")]);
  assert.equal(h.fetches, 1);
  await h.advance(8_000);
  assert.equal(h.fetches, 2);
  await h.advance(8_000);
  assert.equal(h.fetches, 2, "the next try waits for the longer backoff");
});

// ---- coalescing, stale, memory ------------------------------------------------------------

test("a burst of events notifies once per 150 ms window", async () => {
  const h = await ready();
  await h.advance(200);
  const before = h.notified;
  for (let i = 0; i < 50; i += 1) h.follow.ingest(wrap(assign(`c${i}`, `k${i}`)));
  assert.equal(h.notified, before, "nothing before the window ends");
  await h.advance(160);
  assert.equal(h.notified, before + 1);
});

test("an unchanged label keeps its identity so the badge does not re-render", async () => {
  const h = await ready();
  h.follow.ingest(wrap(assign("c1", "k1")));
  const first = h.follow.labelFor("k1");
  h.follow.ingest(wrap(assign("c2", "k2")));
  assert.equal(h.follow.labelFor("k1"), first);
});

test("stale flag turns on when the proof gets old", async () => {
  seq = 10;
  let clock = 0;
  const follow = createLiveFollow({
    now: () => clock,
    schedule: () => () => undefined,
    isVisible: () => true,
    fetchSnapshot: async () => snapshot({ position: { phase: "idle" } }),
  });
  follow.reset({ tenantID: T, sessionID: S });
  await flush();
  assert.equal(follow.getView().stale, false);
  clock = 16_000;
  follow.tick();
  assert.equal(follow.getView().stale, true);
  assert.equal(follow.getView().confirmedAt, 0);
});

test("comment memory is bounded", async () => {
  const h = await ready();
  const changes = (from: number) =>
    Array.from({ length: 50 }, (_, i) => ({
      comment_id: `c${from + i}`,
      comment_key: `k${from + i}`,
      change: "assigned",
    }));
  for (let batch = 0; batch < 16; batch += 1)
    h.follow.ingest(wrap(fact("comment.cluster_assigned", { changes: changes(batch * 50) })));
  assert.equal(text(h.follow, "k799"), "Đang chờ AI");
  assert.equal(text(h.follow, "k0"), "Chưa xác nhận", "oldest dropped past 600");
});

// ---- position ----------------------------------------------------------------------------

test("speaking without media_started stays 'Đang chuẩn bị nói'", () => {
  const base = {
    unit_index: 2,
    unit_count: 10,
    script_cursor: { next_unit_index: 2, unit_count: 10 },
  };
  assert.equal(
    positionView({ phase: "speaking", media_started: false, ...base })?.headline,
    "Đang chuẩn bị nói",
  );
  assert.equal(
    positionView({ phase: "speaking", media_started: true, ...base })?.headline,
    "Đang nói",
  );
  assert.deepEqual(positionView({ phase: "preparing", ...base })?.part, { n: 3, m: 10 });
});

test("answering shows the topic and keeps the script place", () => {
  const view = positionView({
    phase: "answering_comment",
    topic_code: "shipping",
    script_cursor: { next_unit_index: 3, unit_count: 10 },
  });
  assert.equal(view?.headline, "Đang trả lời câu hỏi về giao hàng");
  assert.deepEqual(view?.resume, { n: 4, m: 10 });
  assert.equal(view?.part, null);
});

test("holding, idle, unknown phase", () => {
  assert.equal(positionView({ phase: "holding" })?.headline, "AI đang tạm giữ");
  assert.equal(positionView({ phase: "idle" })?.headline, "Đang chờ");
  assert.equal(positionView({ phase: "mystery" }), null);
  assert.equal(positionView(null), null);
});

test("an out-of-range unit shows no part number", () => {
  assert.equal(positionView({ phase: "preparing", unit_index: 10, unit_count: 10 })?.part, null);
});

// ---- approved text ------------------------------------------------------------------------

async function sha(textValue: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(textValue));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function preparation(spoken: string, versionId = "ver-9", approved = "ver-9"): MerchantPreparation {
  return {
    id: "p",
    product_ids: ["serum"],
    items: {
      serum: {
        state: "APPROVED",
        approved_version_id: approved,
        current_version: { id: versionId, display_text: spoken, spoken_text: spoken },
      },
    },
    merchant_scope: {
      tenant_id: T,
      business_session_id: S,
      fact_source: "x",
      product_facts_version: "1",
      promotion_version: "1",
    },
  };
}

test("units split like the Runtime: blank-line paragraphs, stripped", () => {
  assert.deepEqual(splitUnits("a\n\n  b  \r\n \r\nc\n\n\n"), ["a", "b", "c"]);
});

test("approved text is shown only when its hash matches the Runtime's", async () => {
  const spoken = "Chào cả nhà.\n\nSerum giá 199 nghìn.\n\nChốt đơn nhé.";
  const unit = {
    productId: "serum",
    unitIndex: 1,
    versionId: "ver-9",
    sha: await sha("Serum giá 199 nghìn."),
  };
  assert.equal(await verifiedUnitText(preparation(spoken), unit), "Serum giá 199 nghìn.");
  assert.equal(await verifiedUnitText(preparation(spoken), { ...unit, unitIndex: 2 }), null);
  assert.equal(await verifiedUnitText(preparation(spoken, "draft-1"), unit), null, "newer draft");
  assert.equal(await verifiedUnitText(preparation(spoken, "ver-9", "ver-10"), unit), null);
  assert.equal(await verifiedUnitText(preparation("Khác.\n\nKhác nữa."), unit), null);
});

// ---- transport ----------------------------------------------------------------------------

test("a replay.gap frame (no event_type) triggers a re-read", () => {
  let gaps = 0;
  const options = {
    tenantID: T,
    sessionID: S,
    onEvent: () => undefined,
    onState: () => undefined,
    onGap: () => (gaps += 1),
  };
  emitRealtimeFrame({ event: "replay.gap", data: JSON.stringify({ reason: "x" }) }, options);
  assert.equal(gaps, 1);
});
