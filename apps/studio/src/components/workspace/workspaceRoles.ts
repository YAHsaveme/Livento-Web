import type { AssignableWorkspaceRole } from "../../types";

export const assignableWorkspaceRoles: Array<{
  value: AssignableWorkspaceRole;
  label: string;
  description: string;
}> = [
  { value: "viewer", label: "Chỉ xem", description: "Xem dữ liệu và phiên livestream." },
  {
    value: "content",
    label: "Nội dung",
    description: "Quản lý sản phẩm, kịch bản và nội dung người dẫn AI.",
  },
  {
    value: "operator",
    label: "Điều phối",
    description: "Điều khiển phiên live và hỗ trợ người dẫn AI.",
  },
  { value: "moderator", label: "Kiểm duyệt", description: "Xử lý nội dung chờ duyệt và cảnh báo." },
  { value: "member", label: "Thành viên", description: "Vai trò tương thích, chỉ có quyền đọc." },
  {
    value: "admin",
    label: "Quản trị",
    description: "Quản lý không gian làm việc và toàn bộ hoạt động.",
  },
];
