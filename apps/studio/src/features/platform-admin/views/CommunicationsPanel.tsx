import type { Communications, OutboxTimestamp } from "../operationsContracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";
const datetime = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const oldest = (at: OutboxTimestamp) =>
  at.availability !== "available"
    ? "Chưa có dữ liệu"
    : at.value === null
      ? "Không có bản ghi"
      : datetime(at.value);
export function CommunicationsPanel({ state }: { state: AdminQueryState<Communications> }) {
  if (state.kind !== "ready")
    return (
      <section aria-label="Vận hành thông báo">
        <h3>Vận hành thông báo</h3>
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      </section>
    );
  const outbox = state.data.email_outbox;
  const rows = [
    ["Đang chờ", outbox.pending],
    ["Đang gửi", outbox.sending],
    ["Đã gửi", outbox.sent],
    ["Dừng gửi (dead)", outbox.dead],
    ["Đã hủy", outbox.cancelled],
  ] as const;
  return (
    <section aria-labelledby="admin-communications-title">
      <h3 id="admin-communications-title">Vận hành thông báo</h3>
      <p>
        Thống kê tổng hợp hàng đợi email của các thông báo tạo trong kỳ chọn, theo trạng thái hiện
        tại. Số 0 là kết quả được đo; "Chưa có dữ liệu" là nguồn chưa đo được.
      </p>
      {outbox.dead !== null && outbox.dead > 0 ? (
        <p role="alert">
          Cảnh báo vận hành: {outbox.dead} thông báo đã dừng gửi, cần kiểm tra hệ thống.
        </p>
      ) : null}
      <div className="platform-admin__metric-grid">
        {rows.map(([label, value]) => (
          <MetricCard
            key={label}
            label={label}
            value={value}
            availability={value === null ? "unknown" : "available"}
          />
        ))}
      </div>
      <p>
        Chờ lâu nhất: {oldest(outbox.oldest_pending_at)} · Dừng gửi lâu nhất:{" "}
        {oldest(outbox.oldest_dead_at)} (giờ Việt Nam).
      </p>
      <p>
        Tổng hợp lúc {datetime(state.data.observed_at)} · Khoảng chọn:{" "}
        {datetime(state.data.window.from)} – {datetime(state.data.window.to)}.
      </p>
    </section>
  );
}
