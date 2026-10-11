import type { AdminOverviewV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";

export function UsersView({ state }: { state: AdminQueryState<AdminOverviewV2> }) {
  return (
    <section aria-labelledby="admin-users-title">
      <h2 id="admin-users-title">Người dùng</h2>
      <p>
        Chỉ hiển thị số liệu tổng hợp. Trang quản trị không tải hoặc hiển thị tên, email, số điện
        thoại hay nội dung riêng của người dùng.
      </p>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <div className="platform-admin__metric-grid tw:grid tw:gap-4">
          <MetricCard
            label="Tổng người dùng"
            availability="available"
            value={state.data.registered_users}
          />
          <MetricCard
            label="Người dùng mới"
            availability="available"
            value={state.data.new_users}
          />
          <MetricCard
            label="Đang hoạt động"
            availability="available"
            value={state.data.active_users}
          />
          <MetricCard
            label="Không hoạt động"
            availability="available"
            value={state.data.inactive_users}
          />
          <MetricCard
            label="Có cửa hàng"
            availability="available"
            value={state.data.customers_with_workspace}
          />
        </div>
      )}
    </section>
  );
}
