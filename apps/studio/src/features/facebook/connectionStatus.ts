import type { FacebookCommentAccess, PlatformOAuthConnection } from "../../types";

const permissionLabels: Record<string, string> = {
  pages_read_user_content: "đọc bình luận của người xem",
  pages_read_engagement: "đọc tương tác Trang",
  pages_manage_posts: "quản lý nội dung Trang",
  pages_show_list: "liệt kê Trang",
  pages_manage_metadata: "nhận cập nhật từ Trang",
  business_management: "xem Trang thuộc tài khoản doanh nghiệp",
};

function permissionList(permissions: string[] | undefined) {
  return (permissions || [])
    .map((permission) => permissionLabels[permission] || "quyền truy cập Trang")
    .join(", ");
}

function modeLabel(access: FacebookCommentAccess) {
  return access.mode === "DEVELOPMENT_TEST" ? "Đang dùng thử với Facebook" : "Đã kết nối";
}

function blockedMessage(access: FacebookCommentAccess) {
  switch (access.blocked_reason) {
    case "development_asset_not_permitted":
      return "Trang này chưa được cho phép dùng thử. Hãy liên hệ Livento để được hỗ trợ.";
    case "production_approval_absent":
      return "Quyền truy cập Trang chưa được xác nhận. Hãy liên hệ Livento để được hỗ trợ.";
    case "required_permissions_missing":
      return `Thiếu quyền bắt buộc: ${permissionList(access.missing_permissions)}.`;
    case "permission_evidence_unavailable":
      return "Máy chủ chưa có bằng chứng quyền Facebook đã cấp cho Trang này.";
    case "token_expired":
    case "connection_not_active":
      return "Kết nối Facebook đã hết hạn. Hãy kết nối lại.";
    case "development_configuration_invalid":
      return "Kết nối dùng thử chưa sẵn sàng. Hãy liên hệ Livento để được hỗ trợ.";
    default:
      return "Máy chủ chưa cho phép thao tác Facebook cho Trang này.";
  }
}

export function facebookConnectionStatus(connection: PlatformOAuthConnection) {
  const access = connection.facebook_comment_access;
  if (!access) {
    return {
      state: "unverified" as const,
      mode: "Chưa xác nhận",
      message: "Máy chủ chưa trả về quyết định truy cập Facebook cho Trang này.",
    };
  }
  if (access.allowed) {
    if (access.mode === "DEVELOPMENT_TEST") {
      return {
        state: "permitted" as const,
        mode: modeLabel(access),
        message: "Trang đã được cho phép dùng thử với Facebook.",
      };
    }
    return {
      state: "permitted" as const,
      mode: modeLabel(access),
      message: "Quyền truy cập Trang đã được xác nhận.",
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
