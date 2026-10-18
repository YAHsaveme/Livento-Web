import type { AdminMerchantsV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";

export function MerchantsView({
  state,
  onPageChange,
}: {
  state: AdminQueryState<AdminMerchantsV2>;
  onPageChange?: (offset: number) => void;
}) {
  return (
    <section
      aria-labelledby="admin-merchants-title"
      style={{ overflowWrap: "anywhere", minWidth: 0 }}
    >
      <h2 id="admin-merchants-title">Cửa hàng</h2>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <>
          <p>Tổng số cửa hàng: {state.data.total}</p>
          <DataTable
            caption="Danh sách cửa hàng"
            label="Bảng cửa hàng"
            rows={state.data.items}
            rowKey={(row) => row.id}
            columns={[
              {
                key: "name",
                label: "Tên cửa hàng",
                render: (row) => (
                  <span className="platform-admin__wrap-text">{row.name ?? "Chưa có tên"}</span>
                ),
              },
              {
                key: "id",
                label: "Mã cửa hàng",
                render: (row) => <span className="platform-admin__wrap-text">{row.id}</span>,
              },
              {
                key: "created",
                label: "Ngày tạo (giờ Việt Nam)",
                render: (row) =>
                  new Date(row.created_at).toLocaleString("vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  }),
              },
              { key: "customers", label: "Khách hàng", render: (row) => row.customers },
            ]}
          />
          {!state.data.items.length ? <p>Không có cửa hàng trong danh sách này.</p> : null}
          {onPageChange ? (
            <nav className="platform-admin__pagination" aria-label="Phân trang cửa hàng">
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
                  state.data.offset + state.data.limit >= state.data.total ||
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
