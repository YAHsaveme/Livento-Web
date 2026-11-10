import type {
  FacebookLiveBinding,
  GuidedSessionIdentity,
  PlatformOAuthConnection,
  StreamReadiness,
  StreamSession,
} from "../../types.ts";
import type { LiventoApi } from "../../api.ts";
import { facebookConnectionStatus } from "../facebook/connectionStatus.ts";
import { avatarCreditMessage } from "./avatarCreditMessage.ts";

export const facebookDevelopmentLabel =
  "Chế độ phát triển (tài sản thử nghiệm được phép) — không phải phê duyệt production của Meta";

export function eligibleGuidedConnections(
  connections: PlatformOAuthConnection[],
  tenantID: string,
  now = Date.now(),
) {
  return connections.filter(
    (connection) =>
      connection.tenant_id === tenantID &&
      connection.status === "active" &&
      connection.external_account_id.trim() !== "" &&
      connection.external_account_id !== "pending-connection" &&
      (!connection.token_expires_at || Date.parse(connection.token_expires_at) > now) &&
      (connection.platform === "tiktok" ||
        (connection.platform === "facebook" &&
          facebookConnectionStatus(connection).state === "permitted")),
  );
}

export function guidedIdentity(connection: PlatformOAuthConnection): GuidedSessionIdentity {
  if (connection.platform === "facebook")
    return {
      platform: "facebook",
      platform_connection_id: connection.id,
      platform_account_id: connection.external_account_id,
    };
  if (connection.platform === "tiktok")
    return { platform: "tiktok", platform_account_id: connection.external_account_id };
  throw new Error("Kênh này chưa hỗ trợ tạo phiên hướng dẫn.");
}

export function guidedCreateSignature(
  tenantID: string,
  hostIDs: string[],
  identity: GuidedSessionIdentity,
  choices: Record<string, { avatar_catalog_id: string; voice_id: string }> = {},
) {
  return JSON.stringify([
    tenantID,
    hostIDs,
    hostIDs.map((id) => [choices[id]?.avatar_catalog_id ?? "", choices[id]?.voice_id ?? ""]),
    identity.platform,
    identity.platform_account_id,
    identity.platform === "facebook" ? identity.platform_connection_id : "",
  ]);
}

export const guidedErrorMessages: Record<string, string> = {
  VALIDATION_ERROR: "Thông tin phiên chưa hợp lệ. Hãy kiểm tra người dẫn và tài khoản đã kết nối.",
  PLATFORM_BINDING_FORBIDDEN:
    "Kết nối hoặc Page không còn được phép dùng trong không gian làm việc này.",
  IDEMPOTENCY_CONFLICT:
    "Yêu cầu tạo phiên đã thay đổi. Hãy kiểm tra phiên đã tạo trước khi thử lại.",
  FACEBOOK_LIVE_ACCESS_DENIED: "Quyền tạo Facebook Live chưa được cấp cho Page này.",
  FACEBOOK_LIVE_BINDING_OWNERSHIP: "Live không thuộc đúng phiên, kết nối và Page đã chọn.",
  FACEBOOK_LIVE_RECONCILIATION_REQUIRED: "Kết quả tạo Live cần được đối soát trước khi tiếp tục.",
  FACEBOOK_LIVE_STATE_INCOMPATIBLE:
    "Trạng thái Facebook Live không còn phù hợp. Hãy kiểm tra lại Live.",
  FACEBOOK_LIVE_DESTINATION_MISSING: "Live chưa có điểm nhận tín hiệu hợp lệ.",
  FACEBOOK_LIVE_PROVIDER_ERROR:
    "Facebook chưa hoàn tất yêu cầu. Hãy kiểm tra trạng thái trước khi thử lại.",
  FACEBOOK_LIVE_BINDING_IN_PROGRESS:
    "Facebook đang tạo liên kết Live. Hãy đồng bộ lại sau ít giây.",
  FACEBOOK_LIVE_BINDING_BUSY: "Liên kết Live đang được cập nhật. Hãy thử lại sau ít giây.",
  FACEBOOK_LIVE_BINDING_REQUIRED: "Cần liên kết Facebook Live hợp lệ trước khi bắt đầu chuẩn bị.",
  READINESS_EVIDENCE_REQUIRED: "Nội dung đã duyệt chưa được gắn vào lượt chạy người dẫn hiện tại.",
  MEDIA_CAPABILITY_REQUIRED: "Phiên đã chuẩn bị; chức năng phát hình tới người xem chưa khả dụng.",
};

export function guidedErrorMessage(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  return (
    avatarCreditMessage(error instanceof Error ? error.message : "") ||
    guidedErrorMessages[code] ||
    (error instanceof Error ? error.message : "Không thể hoàn tất thao tác.")
  );
}

export interface FacebookPreparationSnapshot {
  readiness: StreamReadiness;
  binding?: FacebookLiveBinding;
  bindingError?: string;
  development: boolean | null;
}

export async function loadFacebookPreparationSnapshot(
  client: Pick<
    LiventoApi,
    "getFacebookLiveBinding" | "getStreamReadiness" | "listPlatformConnections"
  >,
  stream: StreamSession,
): Promise<FacebookPreparationSnapshot> {
  const [binding, readiness, connections] = await Promise.allSettled([
    client.getFacebookLiveBinding(stream.tenant_id, stream.id),
    client.getStreamReadiness(stream.tenant_id, stream.id),
    client.listPlatformConnections(stream.tenant_id, "facebook"),
  ]);
  // Only server readiness can establish blockers and whether Continue is available.
  if (readiness.status === "rejected") throw readiness.reason;
  return {
    readiness: readiness.value,
    ...(binding.status === "fulfilled"
      ? { binding: binding.value }
      : { bindingError: guidedErrorMessage(binding.reason) }),
    development:
      connections.status === "fulfilled"
        ? connections.value.find((connection) => connection.id === stream.platform_connection_id)
            ?.facebook_comment_access?.mode === "DEVELOPMENT_TEST"
        : null,
  };
}

export async function withGuidedErrors<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    throw new Error(guidedErrorMessage(error), { cause: error });
  }
}

export function readinessMessage(readiness: StreamReadiness) {
  const labels: Record<string, string> = {
    runtime_not_active: "Người dẫn chưa hoạt động",
    merchant_binding_required: "Nội dung đã duyệt chưa được gắn vào phiên",
    facebook_live_binding_required: guidedErrorMessages.FACEBOOK_LIVE_BINDING_REQUIRED,
    platform_binding_forbidden: guidedErrorMessages.PLATFORM_BINDING_FORBIDDEN,
    session_not_ready: "Máy chủ chưa xác nhận phiên sẵn sàng",
    media_capability_unavailable: guidedErrorMessages.MEDIA_CAPABILITY_REQUIRED,
    facebook_ingest_not_received:
      "Facebook chưa nhận được hình từ phiên này. Hãy kết thúc phiên, mở Live Producer của Page trên Facebook để xem cảnh báo rồi tạo phiên mới.",
  };
  return readiness.blockers.map((blocker) => labels[blocker] || blocker).join(". ");
}

export async function startGuidedPreparation(
  client: Pick<LiventoApi, "getStream" | "createFacebookLiveBinding" | "transitionStream">,
  tenantID: string,
  sessionID: string,
) {
  let stream = await client.getStream(tenantID, sessionID);
  if (stream.status === "draft" || stream.status === "scheduled") {
    if (stream.platform === "facebook") await client.createFacebookLiveBinding(tenantID, stream);
    stream = await client.transitionStream(
      tenantID,
      sessionID,
      "start",
      "Chủ sở hữu bắt đầu chuẩn bị từ Studio",
    );
  }
  if (!["preparing", "ready", "live", "paused"].includes(stream.status))
    throw new Error("Phiên không còn ở trạng thái có thể chuẩn bị.");
  return stream;
}

// Facebook P0: the server publishes the Live and the media join owns the egress, so Studio only
// asks for go-live once the server says the session is ready AND media is verified.
export async function requireFacebookMediaReady(
  client: Pick<LiventoApi, "getStream" | "getStreamReadiness">,
  tenantID: string,
  sessionID: string,
): Promise<StreamSession> {
  const stream = await client.getStream(tenantID, sessionID);
  const readiness = await client.getStreamReadiness(tenantID, sessionID);
  if (stream.platform !== "facebook") throw new Error("Phiên này không phải phiên Facebook.");
  if (stream.status !== "ready" || !readiness.dependency_ready)
    throw new Error(readinessMessage(readiness) || "Máy chủ chưa xác nhận phiên sẵn sàng.");
  if (!readiness.media_ready)
    throw new Error("Máy chủ chưa xác nhận hình ảnh đã tới Facebook. Hãy bấm Kiểm tra lại.");
  return stream;
}

// The owner's "start speaking" for a live Facebook P0 session. The server only accepts it against
// the exact execution identity it is currently running, so the identity is read just before.
export async function sendOpeningStart(
  client: Pick<LiventoApi, "getAIRuntimeExecution" | "startAIRuntimeOpening">,
  tenantID: string,
  sessionID: string,
  shownGeneration = "",
) {
  const loaded = await client.getAIRuntimeExecution(tenantID, sessionID);
  // Never start an execution the owner has not seen: if the one on screen was replaced, stop.
  if (shownGeneration && shownGeneration !== loaded.state.generation)
    throw new Error("Phiên người dẫn AI đã đổi so với màn hình đang xem.");
  const response = await client.startAIRuntimeOpening(tenantID, sessionID, {
    tenant_id: loaded.state.tenant_id,
    business_session_id: loaded.state.business_session_id,
    runtime_session_id: loaded.state.runtime_session_id,
    generation: loaded.state.generation,
  });
  if (response.outcome.status === "rejected")
    throw new Error(
      `Máy chủ chưa cho người dẫn AI mở lời (${response.outcome.reason_code || "bị từ chối"}).`,
    );
  return response.outcome.status;
}

export async function requireGuidedReady(
  client: Pick<LiventoApi, "getStream" | "getStreamReadiness">,
  tenantID: string,
  sessionID: string,
): Promise<StreamSession> {
  const stream = await client.getStream(tenantID, sessionID);
  const readiness = await client.getStreamReadiness(tenantID, sessionID);
  if (stream.status !== "ready" || !readiness.dependency_ready)
    throw new Error(readinessMessage(readiness) || "Máy chủ chưa xác nhận phiên sẵn sàng.");
  if (stream.platform === "facebook")
    throw new Error(guidedErrorMessages.MEDIA_CAPABILITY_REQUIRED);
  return stream;
}
