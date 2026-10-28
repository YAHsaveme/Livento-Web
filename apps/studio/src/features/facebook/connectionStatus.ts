import type { FacebookCommentAccess, PlatformOAuthConnection } from "../../types";

const permissionLabels: Record<string, string> = {
  pages_read_user_content: "đọc bình luận của người xem",
  pages_read_engagement: "đọc tương tác Trang",
  pages_manage_posts: "quản lý nội dung Trang",
  pages_show_list: "liệt kê Trang",
  pages_manage_metadata: "nhận cập nhật từ Trang",
};

function permissionList(permissions: string[] | undefined) {
  return (permissions || [])
    .map((permission) => permissionLabels[permission] || permission)
    .join(", ");
}

function modeLabel(access: FacebookCommentAccess) {
  return access.mode === "DEVELOPMENT_TEST" ? "DEVELOPMENT / TEST" : "PRODUCTION";
}

function blockedMessage(access: FacebookCommentAccess) {
  switch (access.blocked_reason) {
    case "development_asset_not_permitted":
      return "Trang này không nằm trong danh sách tài sản DEVELOPMENT / TEST do máy chủ quản lý.";
    case "production_approval_absent":
      return "Chưa có bằng chứng truy cập production; DEVELOPMENT / TEST không đồng nghĩa sẵn sàng production.";
    case "required_permissions_missing":
      return `Thiếu quyền bắt buộc: ${permissionList(access.missing_permissions)}.`;
    case "permission_evidence_unavailable":
      return "Máy chủ chưa có bằng chứng quyền Facebook đã cấp cho Trang này.";
    case "token_expired":
    case "connection_not_active":
      return "Kết nối hoặc token Facebook không còn hợp lệ. Hãy kết nối lại.";
    case "development_configuration_invalid":
      return "Cấu hình DEVELOPMENT / TEST của máy chủ chưa hợp lệ.";
    default:
      return "Máy chủ chưa cho phép thao tác Facebook cho Trang này.";
  }
}

export function facebookConnectionStatus(connection: PlatformOAuthConnection) {
  const access = connection.facebook_comment_access;
  if (!access) {
    return {
      state: "unverified" as const,
      mode: "UNKNOWN",
      message: "Máy chủ chưa trả về quyết định truy cập Facebook cho Trang này.",
    };
  }
  if (access.allowed) {
    if (access.mode === "DEVELOPMENT_TEST") {
      return {
        state: "permitted" as const,
        mode: modeLabel(access),
        message:
          "DEVELOPMENT / TEST được máy chủ cho phép. Điều này không đồng nghĩa sẵn sàng production.",
      };
    }
    return {
      state: "permitted" as const,
      mode: modeLabel(access),
      message:
        "Chế độ PRODUCTION đang được máy chủ kiểm soát theo bằng chứng truy cập riêng của Trang.",
    };
  }
  return {
    state: "limited" as const,
    mode: modeLabel(access),
    message: blockedMessage(access),
  };
}

/** A Page whose access was removed on Facebook is marked disconnected by the server; it is not listed at all. */
export const isRemovedFacebookConnection = (connection: PlatformOAuthConnection) =>
  connection.platform === "facebook" && connection.status === "disconnected";

export const withoutRemovedFacebookConnections = (connections: PlatformOAuthConnection[]) =>
  connections.filter((connection) => !isRemovedFacebookConnection(connection));
