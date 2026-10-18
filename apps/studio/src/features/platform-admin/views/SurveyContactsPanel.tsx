import type { AdminOverviewV2, SurveyContactsV2 } from "../contracts";
import type { SurveyContactsQuery } from "../query";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";
import { DataTable } from "../components/DataTable";

type SurveySelection = Pick<SurveyContactsQuery, "channel" | "cohort">;
export function SurveyContactsPanel({
  state,
  contacts,
  selection,
  onSelectionChange,
  onPageChange,
}: {
  state: AdminQueryState<AdminOverviewV2>;
  contacts: AdminQueryState<SurveyContactsV2>;
  selection: SurveySelection;
  onSelectionChange: (selection: SurveySelection) => void;
  onPageChange: (offset: number) => void;
}) {
  return (
    <section
      className="platform-admin__business-data"
      aria-labelledby="admin-survey-contacts-title"
    >
      <h2 id="admin-survey-contacts-title">Đủ điều kiện liên hệ khảo sát</h2>
      <p>
        Chỉ gồm khách hàng đồng ý liên hệ qua kênh đã chọn. Kênh điện thoại chỉ có số đã xác minh.
        Số lượng tổng hợp theo toàn kỳ; nhóm khảo sát chỉ áp dụng cho danh sách bên dưới.
      </p>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <div className="platform-admin__metric-grid">
          <MetricCard
            label="Đủ điều kiện qua email"
            availability="available"
            value={state.data.survey_email_eligible}
          />
          <MetricCard
            label="Đủ điều kiện qua điện thoại"
            availability="available"
            value={state.data.survey_phone_eligible}
          />
        </div>
      )}
      <div className="platform-admin__filters">
        <label>
          Kênh liên hệ
          <select
            value={selection.channel}
            onChange={(event) =>
              onSelectionChange({
                ...selection,
                channel: event.target.value as SurveySelection["channel"],
              })
            }
          >
            <option value="email">Email</option>
            <option value="phone">Điện thoại đã xác minh</option>
          </select>
        </label>
        <label>
          Nhóm khảo sát
          <select
            value={selection.cohort}
            onChange={(event) =>
              onSelectionChange({
                ...selection,
                cohort: event.target.value as SurveySelection["cohort"],
              })
            }
          >
            <option value="feedback_followup">Đồng ý liên hệ sau góp ý</option>
            <option value="low_rating">Đánh giá thấp</option>
            <option value="active_studio">Có hoạt động Studio</option>
            <option value="new_customer">Khách hàng mới</option>
            <option value="paying_customer">Khách hàng đã thanh toán</option>
          </select>
        </label>
      </div>
      {contacts.kind !== "ready" ? (
        <AdminState kind={contacts.kind === "idle" ? "loading" : contacts.kind} />
      ) : contacts.data.availability !== "available" ? (
        <p>Chưa có dữ liệu nhóm khảo sát. {contacts.data.reason}</p>
      ) : (
        <>
          <p>
            Đã xét {contacts.data.evaluated_candidates} ứng viên trên trang này. Đây không phải tổng
            số liên hệ đủ điều kiện.
          </p>
          <DataTable
            caption="Liên hệ khảo sát đã đồng ý theo kênh"
            label="Bảng liên hệ khảo sát"
            rows={contacts.data.items}
            rowKey={(row) => row.user_id}
            columns={[
              {
                key: "name",
                label: "Khách hàng",
                render: (row) => (
                  <span className="platform-admin__wrap-text">{row.name ?? "Chưa có tên"}</span>
                ),
              },
              {
                key: "contact",
                label: selection.channel === "email" ? "Email" : "Điện thoại đã xác minh",
                render: (row) => (
                  <span className="platform-admin__wrap-text">
                    {selection.channel === "email" ? row.email_masked : row.phone_masked}
                  </span>
                ),
              },
              {
                key: "signup",
                label: "Ngày đăng ký (giờ Việt Nam)",
                render: (row) =>
                  new Date(row.signup_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }),
              },
              {
                key: "consent",
                label: "Cập nhật đồng ý (giờ Việt Nam)",
                render: (row) =>
                  row.consent_updated_at === null
                    ? "Chưa có dữ liệu"
                    : new Date(row.consent_updated_at).toLocaleString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                      }),
              },
              {
                key: "plans",
                label: "Gói hiện tại",
                render: (row) => (
                  <div className="platform-admin__wrap-text">
                    {row.current_subscriptions.length
                      ? row.current_subscriptions.map((plan, index) => (
                          <div key={index}>
                            {plan.plan_name} · {plan.status}
                          </div>
                        ))
                      : "Chưa có gói"}
                  </div>
                ),
              },
            ]}
          />
          {!contacts.data.items.length ? (
            <p>Không có liên hệ đủ điều kiện trên trang ứng viên này.</p>
          ) : null}
          <nav className="platform-admin__pagination" aria-label="Phân trang ứng viên khảo sát">
            <button
              type="button"
              disabled={contacts.data.offset === 0}
              onClick={() => onPageChange(Math.max(0, contacts.data.offset - contacts.data.limit))}
            >
              Trang trước
            </button>
            <span>Trang ứng viên {Math.floor(contacts.data.offset / contacts.data.limit) + 1}</span>
            <button
              type="button"
              disabled={
                !contacts.data.has_more_candidates ||
                contacts.data.offset + contacts.data.limit > 10000
              }
              onClick={() => onPageChange(contacts.data.offset + contacts.data.limit)}
            >
              Trang sau
            </button>
          </nav>
        </>
      )}
    </section>
  );
}
