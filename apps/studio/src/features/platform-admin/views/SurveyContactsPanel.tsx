import type { AdminOverviewV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";

export function SurveyContactsPanel({ state }: { state: AdminQueryState<AdminOverviewV2> }) {
  return (
    <section aria-labelledby="admin-survey-contacts-title">
      <h2 id="admin-survey-contacts-title">Đủ điều kiện liên hệ khảo sát</h2>
      <p>
        Chỉ hiển thị số lượng đủ điều kiện theo từng kênh. Danh sách tên, email và số điện thoại
        không được tải vào giao diện quản trị.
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
    </section>
  );
}
