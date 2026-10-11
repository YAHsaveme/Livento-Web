export type AdminStateKind = "loading" | "forbidden" | "disabled" | "unavailable";
const copy: Record<AdminStateKind, { title: string; detail: string }> = {
  loading: { title: "Đang tải dữ liệu", detail: "LIVENTO đang xác minh số liệu mới nhất." },
  forbidden: {
    title: "Không có quyền truy cập",
    detail: "Phiên quản trị này không được phép đọc khu vực này.",
  },
  disabled: {
    title: "Chức năng chưa được bật",
    detail: "Nguồn dữ liệu này hiện chưa được mở cho trang quản trị.",
  },
  unavailable: {
    title: "Tạm thời không khả dụng",
    detail: "Chưa thể xác minh số liệu. Vui lòng thử lại sau.",
  },
};
export function AdminState({ kind }: { kind: AdminStateKind }) {
  const message = copy[kind];
  return (
    <section
      className={`platform-admin__state platform-admin__state--${kind}`}
      role={kind === "loading" ? "status" : "alert"}
    >
      <h2>{message.title}</h2>
      <p>{message.detail}</p>
    </section>
  );
}
