// Local-only fixture. Not a Vite production entry and never calls TikTok.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { api, ApiError } from "../../src/api";
import { PlatformPanel } from "../../src/components/PlatformPanel";
import { platformIntegrations } from "../../src/mockData";
import { useTikTokPublishing } from "../../src/features/tiktok/use-tiktok-publishing";
import { initialVideoDraft, videoPostRequest } from "../../src/features/tiktok/posting-rules";
import type { TikTokPublication } from "../../src/features/tiktok/types";
import type { PlatformOAuthConnection } from "../../src/types";
import "../../src/styles.scss";
import "../../src/features/tiktok/tiktok-publishing.scss";

const account: PlatformOAuthConnection = {
  id: "fixture-connection",
  tenant_id: "fixture-tenant",
  platform: "tiktok",
  external_account_id: "fixture-open-id",
  account_name: "Cửa hàng kiểm thử",
  status: "active",
  created_at: "2026-09-11T00:00:00Z",
  updated_at: "2026-09-11T00:00:00Z",
};
let scenario = "owner";
let count = 0;
let historyPublic = true;
api.getTikTokReadiness = async () => ({
  platform: "tiktok",
  can_connect_account: true,
  can_read_public_videos: scenario !== "missing-scope",
  can_publish_direct_post: scenario !== "missing-scope",
  can_publish_live_rtmp: false,
  webhook_activity: {
    received_count: 12,
    pending_count: 1,
    processing_count: 1,
    failed_count: 2,
    last_received_at: "2026-09-11T04:05:00Z",
    last_processed_at: "2026-09-11T04:04:00Z",
  },
  oauth: { configured: true, redirect_uri_configured: true, state_protection: true },
  live: {
    public_create_live_api_available: false,
    manual_rtmp_required: true,
    rtmp_publishing_enabled: false,
    embed_domain_approved: false,
    supported_modes: [],
  },
  content_posting: {
    enabled_by_scope: scenario !== "missing-scope",
    required_scopes: ["video.publish"],
    granted_scopes: [
      "user.info.basic",
      "video.list",
      ...(scenario === "missing-scope" ? [] : ["video.publish"]),
    ],
  },
});
api.getTikTokProfile = async () => ({
  connection_id: account.id,
  open_id: account.external_account_id,
  display_name: account.account_name,
});
api.getTikTokCreatorInfo = async () => ({
  creator_nickname: "Cửa hàng kiểm thử",
  creator_username: "livento_fixture",
  creator_avatar_url: "",
  privacy_level_options: ["PUBLIC_TO_EVERYONE", "SELF_ONLY"],
  comment_disabled: false,
  duet_disabled: true,
  stitch_disabled: false,
  max_video_post_duration_sec: 180,
});
api.listStudioMedia = async () => [
  {
    id: "fixture-video",
    tenant_id: "fixture-tenant",
    type: "video",
    status: "ready",
    url: `${window.location.origin}/assets/livento-hero-demo-loop.mp4`,
    metadata: { file_name: "Video cục bộ kiểm tra xem trước.mp4" },
  },
];

api.listTikTokVideos = async (_tenant, _connection, cursor) => {
  if (scenario === "display-error") throw new ApiError("fixture", "TIKTOK_RATE_LIMITED", 429);
  if (scenario === "display-delayed") await new Promise((resolve) => setTimeout(resolve, 1200));
  if (scenario === "display-empty") return { videos: [], has_more: false };
  return {
    videos: [
      {
        id: cursor ? "7548876543210987655" : "7548876543210987654",
        title: cursor
          ? "Video trước đó"
          : "Giới thiệu sản phẩm từ cửa hàng với tiêu đề dài để kiểm tra giao diện điện thoại",
        video_description: "Mô tả video thử nghiệm",
        create_time: 1789190000,
        duration: 30,
        height: 1920,
        width: 1080,
        view_count: "9007199254740993",
        like_count: "0",
        comment_count: undefined,
        share_count: "12",
        is_aigc: true,
        share_url: "javascript:alert(1)",
      },
    ],
    cursor: cursor ? undefined : "1789100000000",
    has_more: !cursor,
  };
};
api.queryTikTokVideos = async () => ({ videos: [], has_more: false });

let savedReceipt: TikTokPublication | undefined;
api.createTikTokVideoPost = async (_tenant, connection, body) => {
  count += 1;
  await new Promise((resolve) => setTimeout(resolve, 300));
  if (scenario === "recovered") {
    savedReceipt = {
      id: "recovered-ledger",
      request_id: body.request_id || "",
      connection_id: connection,
      caption: "Biên nhận phục hồi",
      privacy_level: "SELF_ONLY",
      source: "PULL_FROM_URL",
      status: "PROCESSING_DOWNLOAD",
      publish_id: "recovered-publish",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    throw new Error("Response lost after receipt storage");
  }
  if (scenario === "uncertain") throw new Error("Fixture network interruption");
  return { publish_id: "fixture-publish-1" };
};
api.getTikTokPublications = async (_tenant, connection, cursor) => {
  if (scenario === "history-error") throw new Error("Fixture history failure");
  if (connection !== account.id) return { items: savedReceipt ? [savedReceipt] : [] };
  return {
    items: [
      {
        id: cursor ? "older" : "first",
        request_id: "fixture-request",
        connection_id: connection,
        caption: cursor
          ? "Bài đăng trước"
          : "Video giới thiệu sản phẩm của cửa hàng với chú thích dài để kiểm tra giao diện trên điện thoại",
        privacy_level: "SELF_ONLY",
        source: "PULL_FROM_URL",
        status: cursor
          ? "OUTCOME_UNKNOWN"
          : scenario === "reconciliation-expired"
            ? "PROCESSING_DOWNLOAD"
            : "PUBLISH_COMPLETE",
        publish_id: cursor ? undefined : "fixture-publish",
        publicaly_available_post_id:
          cursor || !historyPublic || scenario === "reconciliation-expired"
            ? []
            : ["7548876543210987654"],
        created_at: "2026-09-12T10:00:00Z",
        updated_at: "2026-09-12T10:02:00Z",
        last_status_checked_at: cursor ? undefined : "2026-09-13T07:00:00Z",
        automatic_check_expired: !cursor && scenario === "reconciliation-expired",
      },
    ],
    next_cursor: cursor ? undefined : "older-page",
  };
};
api.getTikTokPostStatus = async () => ({
  status: "PUBLISH_COMPLETE",
  publicaly_available_post_id: ["7548876543210987654"],
});

function ReceiptHarness() {
  const publishing = useTikTokPublishing("fixture-receipt", scenario, true);
  return (
    <section className="panel tiktok-publishing" style={{ padding: 24 }}>
      <h2>Kiểm tra bộ điều khiển gửi bài bằng fixture</h2>
      <p>Đây là dữ liệu kiểm thử. Không gửi video hoặc chấp nhận điều khoản với TikTok.</p>
      <p role="status">
        Số lần gọi tạo bài: {count}. Trạng thái: {publishing.attempt?.phase || "idle"}. Kết quả:{" "}
        {publishing.status?.status || "chưa có"}.
      </p>
      {publishing.error && <p role="alert">{publishing.error}</p>}
      <button
        className="action-button secondary"
        onClick={() =>
          void publishing.submit(
            videoPostRequest(
              { ...initialVideoDraft, privacy: "SELF_ONLY", consent: true },
              "https://fixture.invalid/video.mp4",
            ),
          )
        }
      >
        Gửi yêu cầu fixture
      </button>
      <button className="action-button secondary" onClick={publishing.reset}>
        Xóa biên nhận fixture
      </button>
    </section>
  );
}
function Fixture() {
  const [mode, setMode] = useState("owner");
  const [visibilitySimulated, setVisibilitySimulated] = useState(false);
  scenario = mode;
  return (
    <main
      style={{ maxWidth: 1280, margin: "0 auto", padding: "24px 16px", display: "grid", gap: 24 }}
    >
      <header>
        <h1>Kiểm tra TikTok cục bộ</h1>
        <p>Dữ liệu mô phỏng. Video cục bộ dùng HTTP nên nút đăng thực tế phải bị chặn.</p>
        <label>
          Kịch bản kiểm thử
          <select value={mode} onChange={(event) => setMode(event.target.value)}>
            <option value="owner">Chủ doanh nghiệp</option>
            <option value="viewer">Chỉ xem</option>
            <option value="missing-scope">Chưa cấp quyền đăng</option>
            <option value="connection-error">Lỗi tải tài khoản</option>
            <option value="uncertain">Gián đoạn lúc gửi</option>
            <option value="recovered">Mất phản hồi nhưng đã lưu biên nhận</option>
            <option value="reconciliation-expired">Quá hạn đối soát tự động</option>
            <option value="history-error">Lỗi tải lịch sử</option>
            <option value="display-error">TikTok giới hạn đọc video</option>
            <option value="display-empty">Chưa có video công khai</option>
            <option value="display-delayed">Tải video chậm</option>
          </select>
        </label>
      </header>
      <PlatformPanel
        key={`platform-${mode}`}
        tenantID="fixture-tenant"
        platform="tiktok"
        canOperate={mode !== "viewer"}
        integrations={platformIntegrations.filter((item) => item.platform.id === "tiktok")}
        connections={mode === "connection-error" ? [] : [account]}
        connectionsLoading={false}
        connectionsError={
          mode === "connection-error" ? "Không thể tải tài khoản đã kết nối. Hãy thử lại." : ""
        }
        onReloadConnections={() => setMode("owner")}
        comment="Bình luận fixture"
        result={null}
        busyAction={null}
        onPlatform={() => {}}
        onComment={() => {}}
        onRoute={() => {}}
        onReadiness={() => {}}
        onConnectPlatform={() => {}}
        onRefreshConnection={() => {}}
        onDisconnectConnection={() => {}}
      />
      <section aria-label="Mô phỏng webhook xuất bản">
        <button
          className="action-button secondary"
          onClick={() => {
            historyPublic = false;
            setVisibilitySimulated(true);
          }}
        >
          Mô phỏng bài không còn công khai
        </button>
        {visibilitySimulated && (
          <p role="status">
            Dữ liệu lịch sử mô phỏng đã nhận webhook; chờ tự cập nhật hoặc làm mới lịch sử.
          </p>
        )}
      </section>
      <ReceiptHarness key={`receipt-${mode}`} />
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
