import { useId } from "react";
import type { AdminUsersV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";

const consent = { unknown: "Chưa có thông tin", opted_in: "Đã đồng ý", opted_out: "Không đồng ý" };
const date = (value: string) => new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
export function UsersView({ state, search, onSearchChange, onPageChange }: {
  state: AdminQueryState<AdminUsersV2>;
  search?: string;
  onSearchChange?: (value: string) => void;
  onPageChange?: (offset: number) => void;
}) {
  const id = useId();
  return <section aria-labelledby={`${id}-title`} style={{ overflowWrap: "anywhere", minWidth: 0 }}>
    <h2 id={`${id}-title`}>Khách hàng</h2>
    {onSearchChange ? <div><label htmlFor={`${id}-search`}>Tìm khách hàng theo tên hoặc email</label><input id={`${id}-search`} type="search" value={search ?? ""} onChange={event => onSearchChange(event.target.value)} /></div> : null}
    {state.kind !== "ready" ? <AdminState kind={state.kind === "idle" ? "loading" : state.kind} /> : <>
      <p>Tổng số khách hàng: {state.data.total}. Thời gian hiển thị theo giờ Việt Nam.</p>
      <DataTable caption="Thông tin khách hàng" label="Bảng thông tin khách hàng" rows={state.data.items} rowKey={row => row.id} columns={[
        { key: "name", label: "Tên", render: row => <span className="platform-admin__wrap-text">{row.name ?? "Chưa có tên"}</span> },
        { key: "email", label: "Email", render: row => <span className="platform-admin__wrap-text">{row.email}</span> },
        { key: "phone", label: "Số điện thoại", render: row => <span className="platform-admin__wrap-text">{row.phone ?? "Chưa có số điện thoại"}</span> },
        { key: "active", label: "Trạng thái", render: row => row.active ? "Đang hoạt động" : "Ngừng hoạt động" },
        { key: "signup", label: "Ngày đăng ký", render: row => date(row.signup_at) },
        { key: "workspaces", label: "Cửa hàng, vai trò và gói dịch vụ", render: row => <>
          {row.workspaces.length ? <ul>{row.workspaces.map(workspace => <li key={workspace.id}>{workspace.name} · {workspace.role}
            {workspace.subscriptions.length ? <ul>{workspace.subscriptions.map((plan, index) => <li key={`${plan.plan_id}-${index}`}>{plan.plan_name}</li>)}</ul> : <p>Chưa có gói dịch vụ</p>}
          </li>)}</ul> : "Chưa có cửa hàng"}
          {row.workspaces_has_more || row.subscriptions_has_more ? <p>Còn thông tin cửa hàng hoặc gói dịch vụ chưa hiển thị.</p> : null}
        </> },
        { key: "activity", label: "Hoạt động gần nhất", render: row => row.last_activity.availability === "available" && row.last_activity.value !== null ? date(row.last_activity.value) : "Chưa có dữ liệu" },
        { key: "consent", label: "Đồng ý liên hệ", render: row => <>Email: {consent[row.email_consent]}<br />Điện thoại: {consent[row.phone_consent]}</> },
      ]} />
      {!state.data.items.length ? <p>Không có khách hàng phù hợp.</p> : null}
      {onPageChange ? <nav aria-label="Phân trang khách hàng">
        <button type="button" disabled={state.data.offset === 0} onClick={() => onPageChange(Math.max(0, state.data.offset - state.data.limit))}>Trang trước</button>
        <button type="button" disabled={state.data.offset + state.data.limit >= state.data.total || state.data.offset + state.data.limit > 10000} onClick={() => onPageChange(state.data.offset + state.data.limit)}>Trang sau</button>
      </nav> : null}
    </>}
  </section>;
}
