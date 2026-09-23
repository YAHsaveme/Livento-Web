import { readFacebookAuthorizationEvidence } from "@livento/web-contract/platforms";
import type { PlatformOAuthConnection } from "../../types";

const pagePermissions = {
  pages_show_list: "chọn Trang",
  pages_read_engagement: "đọc nội dung Trang",
  pages_read_user_content: "đọc bình luận của người xem",
  pages_manage_metadata: "nhận cập nhật từ Trang",
  pages_manage_posts: "quản lý nội dung và phiên phát",
} as const;

export function facebookConnectionStatus(connection: PlatformOAuthConnection, now = Date.now()) {
  if (
    connection.status !== "active" ||
    (connection.token_expires_at && Date.parse(connection.token_expires_at) <= now)
  ) {
    return { state: "reconnect" as const, message: "Cần kết nối lại Facebook để kiểm tra quyền." };
  }
  const evidence = readFacebookAuthorizationEvidence(connection.metadata?.facebook_authorization);
  if (!evidence) {
    return {
      state: "unverified" as const,
      message: "Chưa có xác nhận quyền. Hãy kết nối lại Facebook.",
    };
  }
  const missing = Object.entries(pagePermissions)
    .filter(([permission]) => evidence.permissions[permission] !== "granted")
    .map(([, label]) => label);
  if (missing.length) {
    return {
      state: "limited" as const,
      message: `Cần cấp quyền: ${missing.join(", ")}.`,
    };
  }
  return {
    state: "recorded" as const,
    message: "Đã ghi nhận quyền khi kết nối. Điều kiện phát sẽ được kiểm tra riêng.",
  };
}
