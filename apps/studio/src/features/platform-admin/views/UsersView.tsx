import type { AdminOverviewV2, AdminUsersV2, LastActivityValue } from "../contracts";
import type { AdminPagedQuery } from "../query";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";
import { DataTable } from "../components/DataTable";
import { metricStateLabel } from "../components/metricFormatting";

const datetime = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
function activity(value: LastActivityValue) {
  if (value.availability !== "available") return metricStateLabel(value.availability);
  return value.value === null ? "Chưa có hoạt động trong kỳ" : datetime(value.value);
}
type UserFilters = Pick<AdminPagedQuery, "search" | "state" | "plan">;

export function UsersView({
  state,
  directory,
  filters,
  onFiltersChange,
  onPageChange,
}: {
  state: AdminQueryState<AdminOverviewV2>;
  directory: AdminQueryState<AdminUsersV2>;
  filters: UserFilters;
  onFiltersChange: (filters: UserFilters) => void;
  onPageChange: (offset: number) => void;
}) {
  return (
    <section className="platform-admin__business-data" aria-labelledby="admin-users-title">
      <h2 id="admin-users-title">Khách hàng</h2>
      <p>Cờ tài khoản hiện tại không phải số đo hoạt động sử dụng Studio trong kỳ.</p>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <div className="platform-admin__metric-grid">
          <MetricCard
            label="Tổng khách hàng"
            availability="available"
            value={state.data.registered_users}
          />
          <MetricCard
            label="Khách hàng mới"
            availability="available"
            value={state.data.new_users}
          />
          <MetricCard
            label="Tài khoản đang bật"
            availability="available"
            value={state.data.active_users}
          />
          <MetricCard
            label="Tài khoản đang tắt"
            availability="available"
            value={state.data.inactive_users}
          />
          <MetricCard
            label="Có cửa hàng"
            availability="available"
            value={state.data.customers_with_workspace}
          />
          <MetricCard
            label="Có số điện thoại"
            availability="available"
            value={state.data.customers_with_phone}
          />
        </div>
      )}
      <div className="platform-admin__filters">
        <label>
          Tìm khách hàng
          <input
            type="search"
            maxLength={120}
            value={filters.search ?? ""}
            onChange={(event) => onFiltersChange({ ...filters, search: event.target.value })}
          />
        </label>
        <label>
          Trạng thái tài khoản
          <select
            value={filters.state ?? ""}
            onChange={(event) =>
              onFiltersChange({ ...filters, state: event.target.value as UserFilters["state"] })
            }
          >
            <option value="">Tất cả</option>
            <option value="active">Đang bật</option>
            <option value="inactive">Đang tắt</option>
          </select>
        </label>
        <label>
          Gói dịch vụ
          <input
            maxLength={120}
            value={filters.plan ?? ""}
            onChange={(event) => onFiltersChange({ ...filters, plan: event.target.value })}
          />
        </label>
      </div>
      {directory.kind !== "ready" ? (
        <AdminState kind={directory.kind === "idle" ? "loading" : directory.kind} />
      ) : (
        <>
          <p>Tổng kết quả: {directory.data.total}. Danh sách theo ngày đăng ký trong kỳ đã chọn.</p>
          <DataTable
            caption="Danh bạ khách hàng"
            label="Bảng danh bạ khách hàng"
            rows={directory.data.items}
            rowKey={(row) => row.id}
            columns={[
              {
                key: "contact",
                label: "Khách hàng và liên hệ",
                render: (row) => (
                  <div className="platform-admin__wrap-text">
                    {row.name ?? "Chưa có tên"}
                    <br />
                    {row.email_masked}
                    {row.phone_masked ? (
                      <>
                        <br />
                        {row.phone_masked}
                      </>
                    ) : null}
                  </div>
                ),
              },
              {
                key: "signup",
                label: "Ngày đăng ký (giờ Việt Nam)",
                render: (row) => datetime(row.signup_at),
              },
              {
                key: "state",
                label: "Tài khoản",
                render: (row) => (row.active ? "Đang bật" : "Đang tắt"),
              },
              {
                key: "workspaces",
                label: "Cửa hàng / vai trò / gói",
                render: (row) => (
                  <div className="platform-admin__wrap-text">
                    {row.workspaces.length
                      ? row.workspaces.map((workspace) => (
                          <div key={workspace.id}>
                            {workspace.name} · {workspace.role}
                            {workspace.subscriptions.map((plan, index) => (
                              <div key={index}>
                                {plan.plan_name} · {plan.status}
                              </div>
                            ))}
                          </div>
                        ))
                      : "Chưa có cửa hàng"}
                    {row.workspaces_has_more || row.subscriptions_has_more ? (
                      <p>Danh sách cửa hàng hoặc gói chưa đầy đủ.</p>
                    ) : null}
                  </div>
                ),
              },
              {
                key: "activity",
                label: "Hoạt động Studio gần nhất",
                render: (row) => activity(row.last_activity),
              },
              {
                key: "survey",
                label: "Điều kiện khảo sát theo đồng ý",
                render: (row) => (
                  <span>
                    Email:{" "}
                    {row.active && row.email_masked && row.email_consent === "opted_in"
                      ? "Đủ điều kiện"
                      : "Chưa đủ điều kiện"}
                    <br />
                    Điện thoại:{" "}
                    {row.active &&
                    row.phone_masked &&
                    row.phone_verified_at &&
                    row.phone_consent === "opted_in"
                      ? "Đủ điều kiện"
                      : "Chưa đủ điều kiện"}
                  </span>
                ),
              },
              {
                key: "provider",
                label: "Nhà cung cấp đăng nhập",
                render: () => "Chưa có dữ liệu từ nguồn an toàn",
              },
            ]}
          />
          {!directory.data.items.length ? <p>Không có khách hàng phù hợp.</p> : null}
          <nav className="platform-admin__pagination" aria-label="Phân trang khách hàng">
            <button
              type="button"
              disabled={directory.data.offset === 0}
              onClick={() =>
                onPageChange(Math.max(0, directory.data.offset - directory.data.limit))
              }
            >
              Trang trước
            </button>
            <span>Trang {Math.floor(directory.data.offset / directory.data.limit) + 1}</span>
            <button
              type="button"
              disabled={
                directory.data.offset + directory.data.limit >= directory.data.total ||
                directory.data.offset + directory.data.limit > 10000
              }
              onClick={() => onPageChange(directory.data.offset + directory.data.limit)}
            >
              Trang sau
            </button>
          </nav>
        </>
      )}
    </section>
  );
}
