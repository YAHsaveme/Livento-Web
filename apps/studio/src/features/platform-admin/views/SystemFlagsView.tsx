import { useEffect, useState } from "react";
import { readSystemFlags, type SystemFlag } from "../systemFlagsApi.ts";

const mockFlags: SystemFlag[] = [
  {
    key: "plans",
    label: "Quản lý gói",
    description: "Cho phép xem và chỉnh các gói bán.",
    enabled: true,
  },
  {
    key: "avatars",
    label: "Quản lý avatar",
    description: "Cho phép quản trị danh mục avatar.",
    enabled: true,
  },
  {
    key: "exchange_rate",
    label: "Tỷ giá",
    description: "Có nguồn tỷ giá để quy đổi chi phí.",
    enabled: false,
  },
];

// Read-only: these switches live in the service configuration, so changing one still needs an env change and restart.
export function SystemFlagsView({ token, mock }: { token: string; mock: boolean }) {
  const [flags, setFlags] = useState<SystemFlag[] | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setFlags(null);
    setNote("");
    if (mock) {
      setFlags(mockFlags);
      return;
    }
    void readSystemFlags(token, controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      if (r.kind === "ok") setFlags(r.flags);
      else
        setNote(
          r.kind === "unsupported"
            ? "Máy chủ hiện tại chưa có danh sách trạng thái tính năng. Sẽ hiện sau khi cập nhật."
            : "Chưa tải được trạng thái tính năng. Thử tải lại trang sau ít phút.",
        );
    });
    return () => controller.abort();
  }, [token, mock]);
  return (
    <section
      className="platform-admin__section platform-admin__authoring-settings"
      aria-labelledby="system-flags-title"
    >
      <h2 id="system-flags-title">Trạng thái tính năng hệ thống</h2>
      <p>
        Chỉ xem. Muốn bật hoặc tắt một tính năng, nhờ kỹ thuật đổi cấu hình máy chủ. Không hiển thị
        khóa bí mật hay địa chỉ nội bộ.
      </p>
      {flags ? (
        <ul>
          {flags.map((f) => (
            <li key={f.key}>
              <strong>{f.label}</strong>: {f.enabled ? "Đang bật" : "Đang tắt"}
              <br />
              <small>{f.description}</small>
            </li>
          ))}
        </ul>
      ) : note ? (
        <p role="status">{note}</p>
      ) : (
        <p role="status">Đang tải…</p>
      )}
    </section>
  );
}
