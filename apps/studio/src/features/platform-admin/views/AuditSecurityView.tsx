import type { AdminAuditSecurityV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";
import { MetricCard } from "../components/MetricCard";

export function AuditSecurityView({
  state,
  onPageChange,
}: {
  state: AdminQueryState<AdminAuditSecurityV2>;
  onPageChange?: (offset: number) => void;
}) {
  return (
    <section aria-labelledby="admin-audit-title">
      <h2 id="admin-audit-title">Nhật ký & bảo mật</h2>
      <p>
        Chỉ hiển thị số liệu tổng hợp an toàn về các lượt đọc quản trị; không hiển thị mật khẩu,
        token hay IP nguồn.
      </p>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <>
          <div className="platform-admin__metric-grid">
            <MetricCard
              label="Sự kiện nhật ký"
              availability="available"
              value={state.data.total_events}
            />
          </div>
          <DataTable
            caption="Tổng hợp lượt truy cập quản trị"
            label="Bảng tổng hợp nhật ký quản trị"
            rows={state.data.items}
            rowKey={(row) => [row.route, row.outcome, row.last_recorded_at].join(":")}
            columns={[
              {
                key: "route",
                label: "Khu vực",
                render: (row) => <span className="platform-admin__wrap-text">{row.route}</span>,
              },
              {
                key: "outcome",
                label: "Kết quả",
                render: (row) => <span className="platform-admin__wrap-text">{row.outcome}</span>,
              },
              { key: "events", label: "Số lượt", render: (row) => row.events },
              {
                key: "last",
                label: "Ghi nhận gần nhất",
                render: (row) =>
                  new Date(row.last_recorded_at).toLocaleString("vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  }),
              },
            ]}
          />
          {onPageChange ? (
            <nav className="platform-admin__pagination" aria-label="Phân trang nhật ký quản trị">
              <button
                type="button"
                disabled={state.data.offset === 0}
                onClick={() => onPageChange(Math.max(0, state.data.offset - state.data.limit))}
              >
                Trang trước
              </button>
              <span>Trang {Math.floor(state.data.offset / state.data.limit) + 1}</span>
              <button
                type="button"
                disabled={
                  state.data.items.length < state.data.limit ||
                  state.data.offset + state.data.limit > 10000
                }
                onClick={() => onPageChange(state.data.offset + state.data.limit)}
              >
                Trang sau
              </button>
            </nav>
          ) : null}
        </>
      )}
    </section>
  );
}
