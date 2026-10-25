import React from "react";
import { createRoot } from "react-dom/client";
import { StudioOnAirRoom } from "../../src/components/studio/StudioOnAirRoom";
import { LiveFollowContext } from "../../src/components/studio/LiveFollow";
import { createLiveFollow } from "../../src/features/live-follow/liveFollow";
import { api } from "../../src/api";
import type { RealtimeEvent, StreamSession } from "../../src/types";
import "../../src/styles.scss";
import "../../src/studio-experience.scss";
import "../../src/components/studio/guided-studio.scss";

// ?scenario=normal|preparing|answering|hold|notext|off|failing|flagoff   (default normal)
// window.follow / window.pushFact(inner) / window.skew drive the live parts from the test.
const query = new URL(location.href).searchParams;
const scenario = query.get("scenario") || "normal";
const T = "tenant-fixture";
const S = "session-fixture";
const stream = {
  id: S,
  tenant_id: T,
  title: "Phiên bán serum buổi tối",
  status: "live",
  platform: "facebook",
} as unknown as StreamSession;

const APPROVED = [
  "Chào cả nhà, tối nay mình giới thiệu serum dưỡng ẩm mới.",
  "Serum này giá một trăm chín mươi chín nghìn, giao hàng toàn quốc trong hai đến ba ngày, hoàn tiền trong bảy ngày nếu bạn chưa hài lòng với sản phẩm.",
  "Chốt đơn ngay hôm nay để nhận quà tặng kèm nhé.",
];

async function sha(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const names = [
  ["Lan Anh", "Giá serum bao nhiêu vậy shop?"],
  ["Minh Trang", "Phí giao hàng về Đà Nẵng là bao nhiêu và mấy ngày nhận được hàng ạ?"],
  ["Hùng", "Giao hàng bao lâu?"],
  ["Thu Hà", "Có màu khác không shop?"],
  ["Bảo", "Shop ơi còn hàng không"],
  ["Ngọc", "sdt 0900 000 000 nhắn mình"],
  ["Khoa", "Giá bao nhiêu"],
  ["Mai", "Bạn nào đã dùng rồi cho mình hỏi cách dùng"],
  ["Tuấn", "Cho mình xin link"],
  ["Vy", "Có khuyến mãi gì không ạ"],
  ["Đức", "Chào shop"],
  ["Quỳnh", "!'()* đặc biệt"],
] as const;

const key = (n: number) => `facebook/acc-1/live-1/m${n}`;
const chat: RealtimeEvent[] = names.map(([author, text], index) => ({
  event_id: `chat-${index}`,
  event_type: "livestream.chat.message.received",
  tenant_id: T,
  session_id: S,
  occurred_at: new Date(Date.UTC(2026, 9, 25, 10, 0, index)).toISOString(),
  payload: {
    author,
    text,
    platform: "facebook",
    platform_account_id: "acc-1",
    platform_message_id: index === 11 ? "m!'()*" : `m${index}`,
    metadata: { external_session_id: "live-1" },
  },
}));
// Newest first, like the app's realtime store. Comment 12 has no external session -> no key.
chat[10] = { ...chat[10], payload: { ...chat[10].payload, metadata: {} } };
const events = [...chat].reverse();

const row = (n: number, state: string, extra: Record<string, unknown> = {}) => ({
  comment_id: `c${n}`,
  comment_key: n === 11 ? "facebook/acc-1/live-1/m%21%27%28%29%2A" : key(n),
  state,
  ...extra,
});

function position() {
  const base = {
    turn_id: "turn-s2",
    turn_kind: "script",
    product_id: "serum",
    unit_count: 10,
    segment: { script_set_id: "ss-1", envelope_hash: "h", approved_version_id: "ver-9" },
    script_cursor: { product_id: "serum", next_unit_index: 1, unit_count: 10, completed_units: 1 },
    media_started: false,
  };
  if (scenario === "answering")
    return {
      ...base,
      phase: "answering_comment",
      turn_kind: "qa",
      unit_index: null,
      topic_code: "shipping",
      script_cursor: { ...base.script_cursor, next_unit_index: 2 },
    };
  if (scenario === "hold")
    return { ...base, phase: "holding", unit_index: null, hold_reason: "held" };
  return { ...base, phase: "speaking", unit_index: 1, media_started: scenario !== "preparing" };
}

async function snapshot() {
  if (scenario === "off") return { schema_version: 1, enabled: false, reason: "not_attached" };
  if (scenario === "failing") throw new Error("503");
  const pos: Record<string, unknown> = position();
  if (pos.unit_index === 1) pos.unit_text_sha256 = await sha(APPROVED[1]);
  if (scenario === "notext") pos.unit_text_sha256 = "0".repeat(64);
  return {
    schema_version: 1,
    enabled: true,
    tenant_id: T,
    business_session_id: S,
    runtime_session_id: "rt-1",
    generation: "g1",
    stream_epoch: "e1",
    watermark: 5,
    dropped_events: 0,
    position: pos,
    comments: [
      row(0, "answered", { turn_id: "t-price", final: true }),
      row(1, "selected", { turn_id: "t-ship" }),
      row(2, "answered", { turn_id: "t-price", final: true }),
      row(3, "skipped", { reason_code: "unclassified", final: true }),
      row(4, "answered", { turn_id: "t-defl", final: true }),
      row(5, "skipped", { reason_code: "safety_filtered", final: true }),
      row(6, "answered", { turn_id: "t-solo", final: true }),
      row(7, "deferred", { reason_code: "topic_recently_answered", final: false }),
      row(8, "deferred", { reason_code: "turn_cancelled", final: false }),
      row(9, "skipped", { reason_code: "brand_new_code", final: true }),
      row(11, "pending"),
    ],
    turns: [
      {
        turn_id: "t-price",
        turn_kind: "qa",
        status: "completed",
        topic_code: "price",
        member_count: 3,
        member_ids: ["c0", "c2", "c99"],
        response_kind: "answer",
      },
      {
        turn_id: "t-ship",
        turn_kind: "qa",
        status: "selected",
        topic_code: "shipping",
        member_count: 2,
        member_ids: ["c1", "c12"],
      },
      {
        turn_id: "t-defl",
        turn_kind: "qa",
        status: "completed",
        topic_code: "stock",
        member_count: 2,
        member_ids: ["c4", "c98"],
        response_kind: "deflection",
      },
      {
        turn_id: "t-solo",
        turn_kind: "qa",
        status: "completed",
        topic_code: "usage",
        member_count: 1,
        member_ids: ["c6"],
        response_kind: "answer",
      },
    ],
  };
}

(window as unknown as Record<string, unknown>).skew = 0;
const follow = createLiveFollow({
  fetchSnapshot: () => snapshot(),
  now: () => Date.now() + Number((window as unknown as { skew: number }).skew || 0),
});
(window as unknown as Record<string, unknown>).follow = follow;
(window as unknown as Record<string, unknown>).pushFact = (inner: Record<string, unknown>) =>
  follow.ingest({
    event_id: `bus-${String(inner.source_event_id)}`,
    event_type: "ai.runtime.control.event",
    tenant_id: T,
    session_id: S,
    occurred_at: new Date().toISOString(),
    payload: { event: inner },
  });

api.getMerchantPreparation = async () =>
  ({
    id: "prep",
    product_ids: ["serum"],
    items: {
      serum: {
        state: "APPROVED",
        approved_version_id: "ver-9",
        current_version: {
          id: "ver-9",
          display_text: APPROVED.join("\n\n"),
          spoken_text: APPROVED.join("\n\n"),
        },
      },
    },
    merchant_scope: {},
  }) as never;
api.listProducts = async () => [{ id: "serum", name: "Serum dưỡng ẩm" }] as never;

const noop = () => undefined;
const handlers = Object.fromEntries(
  [
    "onNarrate",
    "onSay",
    "onInterrupt",
    "onTransition",
    "onOpenModeration",
    "onOpenPlatforms",
    "onOpenPreview",
    "onStopRuntime",
    "onStopEgress",
    "onStartRecording",
    "onCopyOBSBrowserSource",
  ].map((name) => [name, noop]),
);

const provider = scenario === "flagoff" ? null : follow;
if (provider) follow.reset({ tenantID: T, sessionID: S });

createRoot(document.getElementById("root") as HTMLElement).render(
  <LiveFollowContext.Provider value={provider}>
    <StudioOnAirRoom
      stream={stream}
      hostName="KOL"
      media={[]}
      sessionAssets={[]}
      isLiveAvatarActive={false}
      canOperate
      busyAction={null}
      events={events}
      realtimeState="connected"
      realtimeDetail=""
      viewerCount={128}
      peakViewerCount={240}
      moderationItems={[]}
      integrations={[]}
      egress={[]}
      commentRelayGrants={[]}
      commentReadiness={null}
      commentRelayIngestURL=""
      runtimeActive
      directInputDisabled
      {...(handlers as object)}
      onCreateCommentRelay={async () => null}
      onRevokeCommentRelay={async () => false}
    />
  </LiveFollowContext.Provider>,
);
