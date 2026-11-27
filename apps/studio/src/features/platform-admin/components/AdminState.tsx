import { adminFailureText, type AdminFailure } from "../adminFailure";

export type AdminStateKind = "loading" | "forbidden" | "disabled" | "unavailable";
type Copy = { title: string; detail?: string };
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
/**
 * `text` overrides the wording per state (each screen says what "not enabled" means for it);
 * `onRetry` adds "Thử lại" to the failure state only.
 */
export function AdminState({
  kind,
  text,
  onRetry,
  failure,
  label,
}: {
  kind: AdminStateKind;
  text?: Partial<Record<AdminStateKind, Copy>>;
  onRetry?: () => void;
  /** Why the read failed and what could not be read: replaces the general failure text. */
  failure?: AdminFailure;
  label?: string;
}) {
  // Without a known failure the general wording stays as it was.
  const why =
    kind === "unavailable" && failure && label ? adminFailureText(failure, label) : undefined;
  const message = { ...copy[kind], ...text?.[kind], ...why };
  return (
    <section
      className={`platform-admin__state platform-admin__state--${kind}`}
      role={kind === "loading" ? "status" : "alert"}
    >
      <h2>{message.title}</h2>
      {message.detail ? <p>{message.detail}</p> : null}
      {kind === "unavailable" && onRetry ? (
        <button type="button" className="platform-admin__ghost" onClick={onRetry}>
          Thử lại
        </button>
      ) : null}
    </section>
  );
}
