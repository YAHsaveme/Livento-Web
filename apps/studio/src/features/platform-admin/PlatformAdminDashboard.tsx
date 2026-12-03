import { platformAdminMockFlag } from "./mockMode";
import * as mockData from "./mockData";
import { CustomerCareView } from "./views/CustomerCareView";
import { Eye, EyeOff, LogOut, Menu, RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import liventoLogo from "./livento-admin-brand";
import { useAdminNavDrawer } from "./useAdminNavDrawer";
import {
  PlatformReadError,
  loginPlatformAdmin,
  readAdminCustomerDetail as realReadAdminCustomerDetail,
  readAdminMerchants as realreadAdminMerchants,
  readTenantWallets,
  readRevenueByPlan as realReadRevenueByPlan,
  revealCustomerContact,
  readAdminOverview as realreadAdminOverview,
  readAdminRevenue as realreadAdminRevenue,
  readAdminRevenueOrders as realreadAdminRevenueOrders,
  readAdminUsers,
  readAuditSecurity as realreadAuditSecurity,
  readAuditRows,
  readDashboard as realreadDashboard,
  readCommunications as realreadCommunications,
  readDataQuality as realreadDataQuality,
  readFeedbackSummary as realreadFeedbackSummary,
  readFeedbackPage,
  readSurveyContacts,
  readGeography as realreadGeography,
  readRealtime as realreadRealtime,
  readStudioAnalytics as realreadStudioAnalytics,
  readWebAnalytics as realreadWebAnalytics,
} from "./client";
import { hasPlatformClaim, platformSession, platformTokenExpiresAt } from "./session";
import { AdminThemeControl } from "./AdminThemeControl";
import {
  readAdminThemePreference,
  resolveAdminTheme,
  setAdminThemePreference,
  type AdminThemePreference,
} from "./theme";
import {
  metricValue,
  queryString,
  type Category,
  type CostInput,
  type Dashboard,
  type Metric,
} from "./contracts";
import { useAdminQuery } from "./useAdminQuery";
import {
  businessQueryString,
  feedbackListQueryString,
  surveyContactsQueryString,
  revenueOrderFiltersForBasis,
  revenueOrdersQueryString,
  revenueCalendarRange,
  rangeQuery,
  vietnamOffsetMs,
  type AdminBucket,
  type AdminRangePreset,
  type RevenueRangePreset,
  type RevenueCalendarDates,
  type AdminRangeQuery,
  type AdminPagedQuery,
  type FeedbackListQuery,
  type SurveyContactsQuery,
  type RevenueOrdersQuery,
} from "./query";
import { paidTimeBasisAvailable, type RevenueTimeBasis } from "./revenueTimeBasis";
import {
  AdminNavigation,
  capabilityGatedViews,
  fullNavigationItems,
  navigationOwner,
  type AdminViewID,
  type CapabilityGatedView,
} from "./AdminNavigation";
import { AdminState } from "./components/AdminState";
import { AdminTabs } from "./components/AdminTabs";
import { AuthoringSettingsView } from "./views/AuthoringSettingsView";
import { SystemFlagsView } from "./views/SystemFlagsView";
import { AIQualityView } from "./views/AIQualityView";
import { AuditSecurityView } from "./views/AuditSecurityView";
import { AvatarsView } from "./views/AvatarsView";
import { AdminAccountView } from "./views/AdminAccountView";
import { LiveSessionsView } from "./views/LiveSessionsView";
import { TtsEndpointView } from "./views/TtsEndpointView";
import { ErrorBoundary } from "../../studio/StudioFaults";
import { CommunicationsPanel } from "./views/CommunicationsPanel";
import { CreditCostsView } from "./views/CreditCostsView";
import { MediaOrdersView } from "./views/MediaOrdersView";
import { createMediaOrdersApi } from "./mediaOrdersApi";
import { createPlansApi } from "./planAdminApi";
import { createOrderCommandsApi } from "./orderCommandsApi";
import { createMockOrderCommandsApi } from "./orderCommandsMock";
import { createMockPlansApi } from "./planAdminMock";
import { mockAuditRows } from "./auditRowsMock";
import { PlansView } from "./views/PlansView";
import { AuditRowsView } from "./views/AuditRowsView";
import { createMockMediaOrdersApi } from "./mediaOrdersMock";
import { SessionCostsSection } from "./views/SessionCostsSection";
import { TenantCostsSection } from "./views/TenantCostsSection";
import { DataQualityView } from "./views/DataQualityView";
import { FeedbackView } from "./views/FeedbackView";
import { GeographyView } from "./views/GeographyView";
import { MerchantsView } from "./views/MerchantsView";
import { LivestreamOperationsView } from "./views/LivestreamOperationsView";
import type { LegacyDashboardViewState } from "./views/LegacyOperationalMetricGrid";
import { OverviewView } from "./views/OverviewView";
import { ProductUsageView } from "./views/ProductUsageView";
import { RealtimeView } from "./views/RealtimeView";
import type { OverviewOperations } from "./views/overviewModel";
import { livestreamNowFromOverview } from "./views/overviewModel";
import { RevenueView } from "./views/RevenueView";
import { SurveyContactsPanel } from "./views/SurveyContactsPanel";
import { UsersView } from "./views/UsersView";
import { CustomerDetailPanel, type CustomerDetailApi } from "./views/CustomerDetailPanel";
import { WebAnalyticsView } from "./views/WebAnalyticsView";
import "./platform-admin.scss";

const categories: [Category, string][] = [
  ["operations", "Vận hành"],
  ["live_quality", "Chất lượng livestream"],
  ["ai_quality", "Chất lượng AI"],
  ["money", "Ví và chi phí"],
  ["merchants", "Cửa hàng"],
  ["business", "Chỉ số kinh doanh"],
];
const labels: Record<string, string> = {
  live_sessions_now: "Phiên có trạng thái kinh doanh đang live",
  terminal_ended: "Lượt thực thi đã kết thúc",
  terminal_failed: "Lượt thực thi lỗi",
  control_lost: "Mất điều khiển",
  runtime_lost: "Mất runtime",
  supervisor_interventions: "Can thiệp bảo vệ",
  business_terminal_divergence: "Trạng thái phiên chưa khớp ở lần thực thi hiện tại",
  orphan_egress_count: "Bản ghi egress chưa dừng của phiên đã kết thúc",
  stuck_session_count: "Phiên bị kẹt",
  fault_to_safe_stop_ms: "Từ sự cố đến dừng an toàn",
  ingest_health: "Sức khỏe đầu vào",
  egress_health: "Sức khỏe đầu ra",
  prepare_to_on_air_ms: "Chuẩn bị đến lên sóng",
  facebook_externally_ended: "Facebook kết thúc bên ngoài",
  comment_to_speech_ms: "Bình luận đến lời nói",
  moderation_blocked: "Nội dung bị chặn",
  moderation_approved: "Nội dung được duyệt",
  moderation_rejected: "Nội dung bị từ chối",
  fallbacks: "Lượt dùng phương án dự phòng",
  llm_error_rate: "Tỷ lệ lỗi LLM",
  tts_error_rate: "Tỷ lệ lỗi giọng nói",
  lemonslice_error_rate: "Tỷ lệ lỗi LemonSlice",
  live_credit_minutes_sold: "Phút live đã bán",
  live_credit_minutes_used: "Phút live đã dùng ròng",
  live_credit_minutes_refunded: "Phút live hoàn lại",
  live_credit_adjustments: "Điều chỉnh phút live",
  provider_cost_per_live_minute: "Chi phí dịch vụ mỗi phút live",
  margin: "Biên lợi nhuận",
  active_merchants: "Cửa hàng có phiên được tạo trong khoảng đã chọn",
  onboarding_completion: "Hoàn tất thiết lập",
  viewers: "Người xem",
  comments: "Bình luận",
  activation_workspaces: "Workspace được tạo trong cohort",
  activation_facebook: "Không gian làm việc đã kết nối Facebook",
  activation_sessions: "Không gian làm việc đã tạo phiên Facebook",
  activation_first_live: "Không gian làm việc đã lên sóng lần đầu",
  activation_repeat_live_7d: "Không gian làm việc live lần hai trong 7 ngày",
  live_success_rate: "Tỷ lệ lượt thực thi kết thúc thành công",
  successful_lives: "Lượt thực thi kết thúc thành công",
  live_duration_median_ms: "Thời lượng lên sóng trung vị",
  live_duration_p90_ms: "Thời lượng lên sóng p90",
  credit_exhaustion_share: "Tỷ lệ lượt lên sóng kết thúc do hết phút live",
  credit_granted_minutes: "Phút live được cấp",
  credit_usage_minutes_gross: "Phút ghi nợ trước hiệu chỉnh",
  credit_adjusted_minutes: "Phút hiệu chỉnh có dấu",
  credit_utilization: "Phút dùng so với phút cấp trong kỳ",
  low_balance_merchant_share: "Tỷ lệ ví được cấp phút live dưới ngưỡng",
  low_balance_threshold: "Ngưỡng số dư thấp đã cấu hình",
  top_five_minutes_share: "Tỷ trọng phút dùng của 5 cửa hàng lớn nhất",
  credit_minute_price: "Giá mỗi phút live đã cấu hình",
  estimated_cost_per_live_minute: "Ước tính cấu hình: chi phí mỗi phút live",
  estimated_cost_per_successful_live: "Ước tính cấu hình: chi phí mỗi lượt thành công",
  estimated_margin: "Ước tính cấu hình: chênh lệch doanh thu và chi phí",
  incident_rate_per_100_lives: "Sự cố trên 100 lượt thực thi",
  orders: "Đơn hàng",
  gmv: "GMV",
  comment_to_order_conversion: "Bình luận chuyển thành đơn hàng",
  viewers_per_live: "Người xem mỗi live",
  comment_answered_rate: "Tỷ lệ bình luận được trả lời",
};
const reasons: Record<string, string> = {
  late_evidence_correction: "Hiệu chỉnh bằng chứng đến muộn",
  media_evidence_mismatch: "Bằng chứng media chưa khớp",
  missing_corroboration: "Thiếu bằng chứng đối chiếu",
  end_not_after_start: "Thời điểm kết thúc chưa hợp lệ",
  unbilled_missing_evidence: "Chưa tính phí do thiếu bằng chứng",
  redacted_other: "Lý do khác đã ẩn chi tiết",
  normal_end: "Kết thúc bình thường",
  merchant_emergency_end: "Cửa hàng dừng khẩn cấp",
  entitlement_exhausted: "Hết phút live",
  pre_live_cancel: "Hủy trước khi lên sóng",
  execution_failed: "Thực thi lỗi",
  runtime_lost: "Mất runtime",
  runtime_error: "Runtime lỗi",
  platform_failed: "Nền tảng lỗi",
  media_failed: "Media lỗi",
  cleanup_failed: "Thu dọn lỗi",
  safety_failed: "Bảo vệ lỗi",
  control_lost: "Mất điều khiển",
  successful_ended: "Kết thúc thành công",
  failed: "Lỗi",
  canceled: "Hủy trước lên sóng",
};
const explanations: Record<string, string> = {
  live_sessions_now: "Theo trạng thái kinh doanh; chưa chứng minh tín hiệu phát bên ngoài.",
  orphan_egress_count: "Theo bản ghi chưa đóng; chưa chứng minh luồng còn phát.",
  live_credit_minutes_used:
    "Ghi nợ trừ tín dụng hiệu chỉnh được ghi trong khoảng đã chọn; có thể âm khi sửa kỳ trước.",
  live_credit_minutes_refunded: "Hiệu chỉnh phút live không chứng minh hoàn tiền.",
  margin: "Chỉ có số liệu khi mọi đầu vào chi phí đã được xác minh.",
};
const measurementReasons: Record<string, string> = {
  business_status_snapshot_not_provider_health: explanations.live_sessions_now,
  recorded_execution_outcomes_not_distinct_business_sessions:
    "Theo lượt thực thi, có thể gồm nhiều lần thực thi của một phiên kinh doanh.",
  recorded_supervisor_terminal_decisions: "Theo quyết định dừng được bộ bảo vệ ghi nhận.",
  current_generation_only: "Đối chiếu lần thực thi hiện tại của phiên.",
  non_stopped_ledger_records_for_terminal_sessions_not_provider_proof:
    explanations.orphan_egress_count,
  no_agreed_stuck_deadline_or_producer: "Chưa có nguồn đo và mốc thời gian xác định phiên bị kẹt.",
  no_correlated_fault_and_confirmed_safe_stop_producer:
    "Chưa có bằng chứng liên kết sự cố với xác nhận dừng an toàn.",
  no_complete_ingest_health_coverage: "Chưa đo đầy đủ sức khỏe đầu vào.",
  no_complete_egress_health_coverage: "Chưa đo đầy đủ sức khỏe đầu ra.",
  preparation_events_lack_execution_generation_correlation:
    "Dữ liệu chuẩn bị chưa liên kết với lần thực thi lên sóng.",
  platform_failure_does_not_prove_external_end:
    "Lỗi nền tảng chưa chứng minh Facebook đã kết thúc phiên bên ngoài.",
  no_correlated_delivered_speech_latency_producer:
    "Chưa đo trọn luồng bình luận đến lời nói đã phát.",
  recorded_moderation_decisions_only: "Theo quyết định kiểm duyệt đã ghi nhận.",
  no_durable_fallback_producer: "Chưa có nguồn ghi nhận bền vững cho phương án dự phòng.",
  no_complete_provider_attempt_denominator:
    "Chưa ghi nhận đầy đủ tổng số lượt gọi dịch vụ để tính tỷ lệ lỗi.",
  credit_grants_do_not_prove_paid_sales: "Cấp phút live chưa chứng minh khách hàng đã thanh toán.",
  net_ledger_debits_minus_adjustment_credits_booked_in_window:
    explanations.live_credit_minutes_used,
  ledger_corrections_do_not_prove_customer_refunds: explanations.live_credit_minutes_refunded,
  recorded_ledger_adjustments_including_zero_amount_audits:
    "Gồm các lần hiệu chỉnh đã ghi nhận, kể cả lần không đổi số dư.",
  all_actual_cost_inputs_and_billable_units_required:
    "Cần mọi chi phí thực tế và số lượng được tính phí; không suy ra từ giá cấu hình.",
  paid_revenue_and_all_actual_cost_inputs_required:
    "Cần doanh thu đã thanh toán và mọi đầu vào chi phí thực tế.",
  merchants_with_sessions_created_in_window: "Theo phiên được tạo trong khoảng đã chọn.",
  no_canonical_onboarding_completion_producer:
    "Chưa có nguồn xác nhận hoàn tất thiết lập thống nhất.",
  no_complete_viewer_measurement: "Chưa có số đo người xem đầy đủ.",
  inbox_intake_is_not_complete_platform_comment_measurement:
    "Bình luận vào hộp thư chưa phải tổng bình luận trên nền tảng.",
  workspace_creation_cohort_recorded_stages_in_sequence:
    "Cohort gồm không gian làm việc được tạo trong kỳ; đếm từng không gian làm việc theo thứ tự tạo → kết nối → tạo phiên → lên sóng trước cuối kỳ.",
  cohort_first_broadcast_timestamp_coverage_incomplete:
    "Có lượt đã lên sóng nhưng thiếu mốc bằng chứng phát; chưa thể xác nhận cohort đầy đủ.",
  no_first_live_cohort: "Chưa có không gian làm việc lên sóng lần đầu để theo dõi lần hai.",
  cohort_seven_day_followup_incomplete:
    "Cohort chưa đủ 7 ngày theo dõi kể từ lần lên sóng đầu tiên.",
  distinct_business_sessions_within_seven_days_of_first_live:
    "Chỉ đếm phiên kinh doanh khác trong 7 ngày; khởi động lại cùng phiên không phải lần live thứ hai.",
  no_recorded_terminal_denominator: "Chưa có kết quả thực thi cuối cùng để tính tỷ lệ.",
  successful_ended_over_recorded_terminal_executions:
    "Thành công gồm kết thúc bình thường, dừng khẩn cấp và hết phút live; chia cho mọi lượt thực thi có kết quả cuối cùng.",
  failed_or_supervisor_terminal_executions_counted_once:
    "Lượt lỗi hoặc do bộ bảo vệ kết thúc; mỗi lượt được tính một lần.",
  no_recorded_terminal_evidence: "Chưa có bằng chứng kết quả thực thi cuối cùng.",
  recorded_successful_terminal_executions:
    "Theo lượt thực thi thành công, có thể gồm nhiều lần của cùng một phiên.",
  no_recorded_on_air_terminal_denominator: "Chưa có kết quả cuối cùng của lượt đã lên sóng.",
  credit_exhausted_over_terminal_executions_that_reached_live:
    "Chia cho các lượt có bằng chứng đã lên sóng và kết quả cuối cùng.",
  exact_generation_first_broadcast_to_terminal_not_confirmed_external_stop:
    "Từ bằng chứng phát đầu tiên đến kết quả cuối cùng của đúng lần thực thi; chưa xác nhận dừng phát bên ngoài.",
  on_air_terminal_timestamp_coverage_incomplete:
    "Thiếu mốc bằng chứng phát cho một số lượt; không thay bằng thời lượng 0.",
  no_recorded_credit_evidence: "Chưa có bằng chứng sổ phút live trước cuối kỳ.",
  recorded_grants_not_paid_sales: "Phút live được cấp chưa chứng minh khách hàng đã thanh toán.",
  usage_debits_booked_in_window_before_adjustments:
    "Ghi nợ được ghi trong kỳ, trước các hiệu chỉnh.",
  signed_adjustment_credits_minus_debits_not_cash_refunds:
    "Tín dụng hiệu chỉnh trừ ghi nợ hiệu chỉnh; có thể âm, không phải hoàn tiền.",
  no_grant_denominator_in_window: "Không có phút live được cấp trong kỳ để tính tỷ lệ.",
  window_usage_debits_over_grants_can_exceed_100:
    "Ghi nợ trong kỳ chia cho phút live cấp trong kỳ; có thể vượt 100% khi dùng số dư kỳ trước.",
  low_balance_threshold_not_configured:
    "Chưa cấu hình ngưỡng số dư thấp; không tự chọn một ngưỡng.",
  no_recorded_granted_merchant_denominator: "Chưa có ví được cấp phút live để tính tỷ lệ.",
  recorded_funded_wallets_at_window_end_below_configured_threshold:
    "Số dư sổ phút live tại cuối kỳ thấp hơn ngưỡng cấu hình; chỉ gồm ví đã được cấp phút live.",
  no_usage_minute_denominator_in_window: "Không có phút ghi nợ trong kỳ để tính tỷ trọng.",
  top_five_merchants_share_of_booked_usage_debits:
    "Theo phút ghi nợ của mọi cửa hàng trong kỳ, độc lập với phân trang.",
  no_commerce_audience_or_per_comment_attribution_producer:
    "Chưa có nguồn đo đơn hàng, người xem và liên kết từng bình luận với kết quả.",
  operator_input_not_configured: "Chưa cấu hình đầu vào này.",
  operator_configured_not_observed_revenue:
    "Giá trị do người vận hành cấu hình; không chứng minh doanh thu đã thanh toán.",
  all_four_cost_inputs_required:
    "Cần đủ 4 đầu vào chi phí được cấu hình; thiếu một đầu vào thì chưa có ước tính.",
  configured_costs_and_recorded_usage_and_success_denominator_required:
    "Cần đủ chi phí cấu hình, phút ghi nợ và lượt thành công trong kỳ.",
  configured_price_and_all_costs_and_recorded_credit_units_required:
    "Cần giá phút live, đủ 4 chi phí cấu hình và số phút trong sổ.",
  configured_estimate_not_actual_spend_or_paid_margin:
    "Ước tính theo cấu hình và số phút trong sổ trong kỳ; không phải chi tiêu thực tế hay lợi nhuận đã thu tiền.",
};
const costLabels: Record<CostInput["provider"], string> = {
  lemonslice_over_cap: "LemonSlice vượt hạn mức",
  llm: "LLM",
  gpu: "GPU",
  livekit: "LiveKit",
};
const units: Record<Metric["unit"], string> = {
  count: "",
  ms: "ms",
  minutes: "phút",
  "USD/minute": "USD/phút",
  USD: "USD",
  percent: "%",
};
type ReadState =
  | { key: string; kind: "ready"; data: Dashboard }
  | { key: string; kind: "loading" | "forbidden" | "disabled" | "unavailable" };

function MetricValue({ metric }: { metric: Metric }) {
  return (
    <>
      <strong>{metricValue(metric)}</strong>
      {metric.availability === "available" && units[metric.unit] && (
        <span className="platform-admin__unit">{units[metric.unit]}</span>
      )}
    </>
  );
}
function Metrics({ items }: { items: Metric[] }) {
  return (
    <dl className="platform-admin__metrics">
      {items.map((item) => (
        <div key={item.id} className="platform-admin__metric" data-availability={item.availability}>
          <dt>{labels[item.id]}</dt>
          <dd>
            <MetricValue metric={item} />
          </dd>
          {(measurementReasons[item.reason || ""] || explanations[item.id]) && (
            <dd className="platform-admin__explanation">
              {measurementReasons[item.reason || ""] || explanations[item.id]}
            </dd>
          )}
          {item.breakdown && item.breakdown.some((part) => reasons[part.reason]) && (
            <dd className="platform-admin__breakdown">
              <ul>
                {item.breakdown
                  .filter((part) => reasons[part.reason])
                  .map((part) => (
                    <li key={part.reason}>
                      {reasons[part.reason]}: {part.value}
                    </li>
                  ))}
              </ul>
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}
function datetime(value: string) {
  return new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}
const careTabs = [
  { id: "customer-care", label: "Hồ sơ hỗ trợ" },
  { id: "feedback", label: "Góp ý" },
  { id: "survey", label: "Khảo sát" },
] as const;
function operationalView(view: AdminViewID): boolean {
  return (
    view === "livestream" ||
    view === "ai-quality" ||
    view === "credit-costs" ||
    view === "cost-tenants"
  );
}

export function PlatformAdminDashboard() {
  const mock = typeof platformAdminMockFlag === "function" && platformAdminMockFlag();
  const realToken = useSyncExternalStore(platformSession.subscribe, platformSession.read);
  const token = mock ? "local-preview-only" : realToken;
  const [clock, setClock] = useState(Date.now());
  const authorized = mock || hasPlatformClaim(token, clock);
  const [themePreference, setThemePreferenceState] = useState<AdminThemePreference>(() =>
    readAdminThemePreference(),
  );
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const resolvedTheme = resolveAdminTheme(themePreference, systemDark);
  function changeTheme(value: AdminThemePreference) {
    setThemePreferenceState(value);
    setAdminThemePreference(value);
  }
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<"" | "bad" | "limited" | "down">("");
  // Kept in memory only (never stored) so the 15-minute operator token can be renewed while the page is open.
  const creds = useRef<{ email: string; password: string } | null>(null);
  const sessionLifecycle = useRef({ generation: 0, mounted: true });
  useEffect(() => {
    sessionLifecycle.current.mounted = true;
    const unsubscribe = platformSession.subscribe(() => {
      sessionLifecycle.current.generation += 1;
      creds.current = null;
    });
    return () => {
      unsubscribe();
      sessionLifecycle.current.generation += 1;
      sessionLifecycle.current.mounted = false;
      creds.current = null;
    };
  }, []);
  const adminContentRef = useRef<HTMLDivElement | null>(null);
  async function signIn(e: string, pw: string) {
    if (mock) return;
    const generation = ++sessionLifecycle.current.generation;
    const identity = platformSession.read();
    const isCurrent = () =>
      sessionLifecycle.current.mounted &&
      sessionLifecycle.current.generation === generation &&
      platformSession.read() === identity;
    try {
      const nextToken = await loginPlatformAdmin(e, pw);
      if (!isCurrent()) return;
      platformSession.set(nextToken);
      creds.current = { email: e, password: pw };
      setLoginError("");
      setOffset(0);
    } catch (error) {
      if (!isCurrent()) return;
      creds.current = null;
      const status = error instanceof PlatformReadError ? error.status : 503;
      setLoginError(status === 401 ? "bad" : status === 429 ? "limited" : "down");
    }
  }
  const [rangePreset, setRangePreset] = useState<AdminRangePreset>("day");
  const [windowRange, setWindowRange] = useState(() => {
    const initial = rangeQuery("day");
    return { from: initial.from, to: initial.to };
  });
  const [v2Base, setV2Base] = useState(() => rangeQuery("day"));
  // The time series are grouped by day, week or month; each period starts with its natural grouping
  // and the person can change it (the API groups in Vietnam time).
  const [bucketChoice, setBucketChoice] = useState<AdminBucket | null>(null);
  const v2Range = bucketChoice ? { ...v2Base, bucket: bucketChoice } : v2Base;
  // The operational sources only answer up to 31 days: a longer period is read as the last 31 days there.
  const operationalPresetOf = (preset: AdminRangePreset): AdminRangePreset =>
    preset === "12m" || preset === "year" ? "31d" : preset;
  const [offset, setOffset] = useState(0);
  const [tab, setTab] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [limit, setLimit] = useState(25);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<ReadState | null>(null);
  const [activeView, setActiveView] = useState<AdminViewID>("overview");
  const navDrawer = useAdminNavDrawer(authorized);
  const dismissNavDrawer = navDrawer.dismiss;
  // Picking a destination closes the mobile drawer. Content focus waits for that close to commit:
  // while the drawer is modal the content is inert, so a frame-timed focus alone can be dropped.
  const drawerWasModal = useRef(false);
  drawerWasModal.current = navDrawer.modal;
  const focusAfterDrawer = useRef(false);
  useEffect(() => {
    focusAfterDrawer.current = drawerWasModal.current;
    dismissNavDrawer();
  }, [activeView, dismissNavDrawer]);
  useEffect(() => {
    if (navDrawer.open || !focusAfterDrawer.current) return;
    focusAfterDrawer.current = false;
    adminContentRef.current?.focus();
  }, [navDrawer.open]);
  const activeNavigationLabel =
    fullNavigationItems.find(([id]) => id === navigationOwner(activeView))?.[1] ?? "Tổng quan";
  const [merchantOffset, setMerchantOffset] = useState(0);
  const [auditOffset, setAuditOffset] = useState(0);
  const [userOffset, setUserOffset] = useState(0);
  const [selectedCustomer, setSelectedCustomer] = useState("");
  const customerOpener = useRef<HTMLElement | null>(null);
  const [creditTenant, setCreditTenant] = useState("");
  useEffect(() => setSelectedCustomer(""), [activeView]);
  const [userFilters, setUserFilters] = useState<
    Pick<AdminPagedQuery, "search" | "state" | "plan">
  >({ search: "", state: "", plan: "" });
  function changeUserFilters(filters: typeof userFilters) {
    setUserFilters(filters);
    setUserOffset(0);
  }
  const [feedbackOffset, setFeedbackOffset] = useState(0);
  const [revenuePlanFilter, setRevenuePlanFilter] =
    useState<Required<Pick<RevenueOrdersQuery, "plan_code" | "product_kind">>>();
  function changeRevenuePlanFilter(filter: typeof revenuePlanFilter) {
    setRevenuePlanFilter(filter);
    setRevenueOrdersOffset(0);
  }
  const [revenueOrdersOffset, setRevenueOrdersOffset] = useState(0);
  const [revenueOrdersFilters, setRevenueOrdersFilters] = useState<
    Pick<RevenueOrdersQuery, "order_status" | "credit_grant" | "order_id">
  >({ order_status: "", credit_grant: "" });
  function changeRevenueOrdersFilters(filters: typeof revenueOrdersFilters) {
    setRevenueOrdersFilters(filters);
    setRevenueOrdersOffset(0);
  }
  const [revenueOrdersBasisChoice, setRevenueOrdersBasisChoice] =
    useState<RevenueTimeBasis>("created_at");
  function changeRevenueOrdersBasis(basis: RevenueTimeBasis) {
    setRevenueOrdersBasisChoice(basis);
    setRevenueOrdersOffset(0);
  }
  const [feedbackFilters, setFeedbackFilters] = useState<
    Pick<FeedbackListQuery, "category" | "rating" | "follow_up" | "status">
  >({});
  function changeFeedbackFilters(filters: typeof feedbackFilters) {
    setFeedbackFilters(filters);
    setFeedbackOffset(0);
  }
  const [surveyOffset, setSurveyOffset] = useState(0);
  const [surveySelection, setSurveySelection] = useState<
    Pick<SurveyContactsQuery, "channel" | "cohort">
  >({ channel: "email", cohort: "feedback_followup" });
  function changeSurveySelection(selection: typeof surveySelection) {
    setSurveySelection(selection);
    setSurveyOffset(0);
  }
  function resetScopedOffsets() {
    setOffset(0);
    setMerchantOffset(0);
    setAuditOffset(0);
    setUserOffset(0);
    setFeedbackOffset(0);
    setRevenueOrdersOffset(0);
    setSurveyOffset(0);
  }
  const [quarterRange, setQuarterRange] = useState<ReturnType<typeof rangeQuery> | null>(null);
  const [customRange, setCustomRange] = useState<{
    dates: RevenueCalendarDates;
    query: AdminRangeQuery;
  } | null>(null);
  const [customDraft, setCustomDraft] = useState<RevenueCalendarDates | null>(null);
  const [customError, setCustomError] = useState("");
  const activeQuarterRange = activeView === "revenue" ? quarterRange : null;
  const activeCustomRange = activeView === "revenue" ? customRange : null;
  const revenueRange = activeQuarterRange ?? activeCustomRange?.query ?? v2Range;

  function changeRangePreset(preset: RevenueRangePreset | "custom") {
    if (preset === "custom") {
      setCustomError("");
      setCustomDraft(customRange?.dates ?? { start: "", end: "" });
      return;
    }
    if (activeView === "revenue") {
      setCustomError("");
      setCustomDraft(null);
      setCustomRange(null);
    }
    if (preset === "quarter") {
      setQuarterRange(rangeQuery("quarter"));
      setRevenueOrdersOffset(0);
      return;
    }
    setQuarterRange(null);
    applyRangePreset(preset);
  }

  function applyCustomRevenueRange() {
    if (!customDraft) return;
    const query = revenueCalendarRange(customDraft, revenueRange.bucket);
    if (typeof query === "string") {
      setCustomError(query);
      return;
    }
    setCustomError("");
    setQuarterRange(null);
    setCustomRange({ dates: customDraft, query });
    setRevenueOrdersOffset(0);
  }

  function changeBucket(bucket: AdminBucket) {
    if (activeQuarterRange) setQuarterRange({ ...activeQuarterRange, bucket });
    else if (activeCustomRange) {
      setCustomRange({ ...activeCustomRange, query: { ...activeCustomRange.query, bucket } });
      setRevenueOrdersOffset(0);
    } else setBucketChoice(bucket);
  }

  function applyRangePreset(preset: AdminRangePreset) {
    const now = new Date();
    const nextV2 = rangeQuery(preset, now);
    const operationalPreset = operationalPresetOf(preset);
    const nextOperational = rangeQuery(operationalPreset, now);
    setRangePreset(preset);
    setV2Base(nextV2);
    setBucketChoice(null);
    setWindowRange({ from: nextOperational.from, to: nextOperational.to });
    resetScopedOffsets();
  }
  // Tabs inside "Chăm sóc khách hàng": keep focus on the tab bar instead of jumping to the page.
  function changeCareTab(view: AdminViewID) {
    setActiveView(view);
    resetScopedOffsets();
  }
  function changeAdminView(view: AdminViewID) {
    setActiveView(view);
    if (operationalView(view) && operationalPresetOf(rangePreset) !== rangePreset)
      applyRangePreset("31d");
    else resetScopedOffsets();
    window.requestAnimationFrame(() => adminContentRef.current?.focus());
  }
  const query = { ...windowRange, limit, offset };
  const readAdminOverview = mock ? mockData.readAdminOverview : realreadAdminOverview;
  const readAdminRevenue = mock ? mockData.readAdminRevenue : realreadAdminRevenue;
  const readAdminRevenueOrders = mock
    ? mockData.readAdminRevenueOrders
    : realreadAdminRevenueOrders;
  const readAdminMerchants = mock ? mockData.readAdminMerchants : realreadAdminMerchants;
  const readWebAnalytics = mock ? mockData.readWebAnalytics : realreadWebAnalytics;
  const readStudioAnalytics = mock ? mockData.readStudioAnalytics : realreadStudioAnalytics;
  const readRealtime = mock ? mockData.readRealtime : realreadRealtime;
  const readGeography = mock ? mockData.readGeography : realreadGeography;
  const readCommunications = mock ? mockData.readCommunications : realreadCommunications;
  const readDataQuality = mock ? mockData.readDataQuality : realreadDataQuality;
  const readFeedbackSummary = mock ? mockData.readFeedbackSummary : realreadFeedbackSummary;
  const readAuditSecurity = mock ? mockData.readAuditSecurity : realreadAuditSecurity;
  const readDashboard = mock ? mockData.readDashboard : realreadDashboard;
  const key = `${token}|${queryString(query)}|${revision}`;
  const visible = authorized && state?.key === key ? state : null;
  const legacyOperationalState: LegacyDashboardViewState = !visible
    ? { kind: "loading" }
    : visible.kind === "ready"
      ? { kind: "ready", data: visible.data }
      : { kind: visible.kind };
  const v2Paged = { ...v2Range, limit: 25, offset: 0 };
  const v2Key = `${v2Range.from}|${v2Range.to}|${v2Range.bucket}|${revision}`;
  const customerDetailApi = useMemo<CustomerDetailApi>(
    () =>
      mock
        ? {
            read: (id) => mockData.readAdminCustomerDetail(token, id),
            reveal: (id, input) => mockData.revealCustomerContact(token, id, input),
            wallets: (tenant) => mockData.readTenantWallets(token, tenant),
          }
        : {
            read: (id, signal) => realReadAdminCustomerDetail(token, id, signal),
            reveal: (id, input, signal) => revealCustomerContact(token, id, input, signal),
            wallets: (tenant, signal) => readTenantWallets(token, tenant, signal),
          },
    [mock, token],
  );
  const usersQuery = { ...v2Range, ...userFilters, limit: 25, offset: userOffset };
  const usersState = useAdminQuery({
    token,
    key: `users|${v2Key}|${businessQueryString(usersQuery)}`,
    enabled: authorized && (typeof mock === "undefined" || !mock) && activeView === "users",
    load: (signal) => readAdminUsers(token, usersQuery, signal),
  });
  const overviewState = useAdminQuery({
    token,
    key: `overview|${v2Key}`,
    enabled: authorized && ["overview", "users", "survey"].includes(activeView),
    load: (signal) => readAdminOverview(token, v2Paged, signal),
  });
  const revenueKey = `${revenueRange.from}|${revenueRange.to}|${revenueRange.bucket}|${revision}`;
  const revenuePeriodPreset =
    activeView === "revenue" && customDraft
      ? "custom"
      : activeQuarterRange
        ? "quarter"
        : rangePreset;
  const revenueState = useAdminQuery({
    token,
    key: `revenue|${revenueKey}`,
    enabled: authorized && (activeView === "overview" || activeView === "revenue"),
    load: (signal) => readAdminRevenue(token, { ...revenueRange, limit: 25, offset: 0 }, signal),
  });
  const paidTimeAvailable = paidTimeBasisAvailable(import.meta.env, Boolean(mock));
  // Without a confirmed API the choice is ignored, so the list can never claim to be the paid cohort.
  const revenueOrdersBasis: RevenueTimeBasis = paidTimeAvailable
    ? revenuePlanFilter
      ? "paid_at"
      : revenueOrdersBasisChoice
    : "created_at";
  const revenueOrdersQuery: RevenueOrdersQuery = {
    ...revenueRange,
    ...(revenuePlanFilter && paidTimeAvailable
      ? revenuePlanFilter
      : revenueOrderFiltersForBasis(revenueOrdersFilters, revenueOrdersBasis)),
    order_id: revenueOrdersFilters.order_id,
    time_basis: revenueOrdersBasis,
    limit: 25,
    offset: revenueOrdersOffset,
  };
  const revenueOrdersState = useAdminQuery({
    token,
    key: `revenue-orders|${revision}|${revenueOrdersQueryString(revenueOrdersQuery)}`,
    enabled: authorized && activeView === "revenue",
    load: (signal) => readAdminRevenueOrders(token, revenueOrdersQuery, signal),
  });
  const revenuePlansState = useAdminQuery({
    token,
    key: `revenue-plans|${revenueKey}`,
    enabled: authorized && activeView === "revenue",
    load: (signal) =>
      mock
        ? mockData.readRevenueByPlan(token, revenueRange)
        : realReadRevenueByPlan(token, revenueRange, signal),
  });
  const mediaOrdersApi = useMemo(
    () => (mock ? createMockMediaOrdersApi() : createMediaOrdersApi(token)),
    [mock, token],
  );
  const orderCommandsApi = useMemo(
    () => (mock ? createMockOrderCommandsApi() : createOrderCommandsApi(token)),
    [mock, token],
  );
  const plansApi = useMemo(
    () => (mock ? createMockPlansApi() : createPlansApi(token)),
    [mock, token],
  );
  const webState = useAdminQuery({
    token,
    key: `web|${v2Key}`,
    enabled: authorized && (activeView === "overview" || activeView === "web-analytics"),
    load: (signal) => readWebAnalytics(token, v2Range, signal),
  });
  const studioState = useAdminQuery({
    token,
    key: `studio|${v2Key}`,
    enabled: authorized && (activeView === "overview" || activeView === "studio-usage"),
    load: (signal) => readStudioAnalytics(token, v2Range, signal),
  });
  const realtimeState = useAdminQuery({
    token,
    key: `realtime|${revision}`,
    enabled: authorized && activeView === "overview",
    load: (signal) => readRealtime(token, signal),
  });
  const geographyState = useAdminQuery({
    token,
    key: `geography|${v2Key}`,
    enabled: authorized && (activeView === "overview" || activeView === "geography"),
    load: (signal) => readGeography(token, v2Range, signal),
  });
  const dataQualityState = useAdminQuery({
    token,
    key: `data-quality|${v2Key}`,
    enabled: authorized && activeView === "data-quality",
    load: (signal) => readDataQuality(token, v2Range, signal),
  });
  const communicationsState = useAdminQuery({
    token,
    key: `communications|${v2Key}`,
    enabled: authorized && activeView === "notifications",
    load: (signal) => readCommunications(token, v2Range, signal),
  });
  const auditQuery = { ...v2Range, limit: 25, offset: auditOffset };
  const auditState = useAdminQuery({
    token,
    key: `audit|${v2Key}|${auditOffset}`,
    enabled: authorized && activeView === "audit-security",
    load: (signal) => readAuditSecurity(token, auditQuery, signal),
  });
  const feedbackState = useAdminQuery({
    token,
    key: `feedback|${v2Key}`,
    enabled: authorized && (activeView === "overview" || activeView === "feedback"),
    load: (signal) => readFeedbackSummary(token, v2Range, signal),
  });
  const feedbackQuery = {
    from: v2Range.from,
    to: v2Range.to,
    ...feedbackFilters,
    limit: 25,
    offset: feedbackOffset,
  };
  const feedbackPageState = useAdminQuery({
    token,
    key: `feedback-page|${v2Key}|${feedbackListQueryString(feedbackQuery)}`,
    enabled: authorized && (typeof mock === "undefined" || !mock) && activeView === "feedback",
    load: (signal) => readFeedbackPage(token, feedbackQuery, signal),
  });
  const surveyQuery = {
    from: v2Range.from,
    to: v2Range.to,
    ...surveySelection,
    limit: 25,
    offset: surveyOffset,
  };
  const surveyState = useAdminQuery({
    token,
    key: `survey|${v2Key}|${surveyContactsQueryString(surveyQuery)}`,
    enabled: authorized && (typeof mock === "undefined" || !mock) && activeView === "survey",
    load: (signal) => readSurveyContacts(token, surveyQuery, signal),
  });
  const merchantsQuery = { ...v2Range, limit: 25, offset: merchantOffset };
  const merchantsState = useAdminQuery({
    token,
    key: `merchants|${v2Key}|${merchantOffset}`,
    enabled: authorized && activeView === "merchants",
    load: (signal) => readAdminMerchants(token, merchantsQuery, signal),
  });

  // Studio usage and regions depend on producers that may not exist yet. They stay out of the menu
  // until the API has answered once, and stay available after that (even when the overview unmounts).
  const [capable, setCapable] = useState<readonly CapabilityGatedView[]>([]);
  useEffect(() => setCapable([]), [token]);
  useEffect(() => {
    const answered: CapabilityGatedView[] = [];
    // A real failure (5xx, 403) also opens the entry so the fault can be inspected; only "not found" hides it.
    const present = (kind: string) => ["ready", "unavailable", "forbidden"].includes(kind);
    if (present(studioState.kind)) answered.push("studio-usage");
    if (present(geographyState.kind)) answered.push("geography");
    if (answered.some((view) => !capable.includes(view)))
      setCapable([...new Set([...capable, ...answered])]);
  }, [studioState.kind, geographyState.kind]);
  const menuItems = fullNavigationItems.filter(
    ([id]) =>
      !(capabilityGatedViews as readonly string[]).includes(id) ||
      capable.includes(id as CapabilityGatedView) ||
      activeView === id,
  );

  useEffect(() => {
    if (themePreference !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    setSystemDark(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [themePreference]);
  useEffect(() => {
    const interval = window.setInterval(() => setClock(Date.now()), 10000);
    return () => window.clearInterval(interval);
  }, []);
  useEffect(() => {
    if (mock || !token || !hasPlatformClaim(token)) return;
    const timer = window.setTimeout(
      () => setClock(Date.now()),
      Math.min(2147483647, Math.max(0, platformTokenExpiresAt(token) - Date.now())),
    );
    return () => window.clearTimeout(timer);
  }, [token]);
  useEffect(() => {
    if (mock || !token || !hasPlatformClaim(token) || !creds.current) return;
    const timer = window.setTimeout(
      () => {
        const saved = creds.current;
        if (saved && platformSession.read() === token && hasPlatformClaim(token))
          void signIn(saved.email, saved.password);
      },
      Math.min(2147483647, Math.max(0, platformTokenExpiresAt(token) - Date.now() - 60000)),
    );
    return () => window.clearTimeout(timer);
  }, [token]);
  useEffect(() => {
    if (!authorized) {
      setState(null);
      return;
    }
    const controller = new AbortController();
    setState({ key, kind: "loading" });
    void readDashboard(token, query, controller.signal)
      .then((data) => {
        if (
          !controller.signal.aborted &&
          (mock || (platformSession.read() === token && hasPlatformClaim(token)))
        )
          setState({ key, kind: "ready", data });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (!mock && platformSession.read() !== token)) return;
        const status = error instanceof PlatformReadError ? error.status : 503;
        setState({
          key,
          kind:
            status === 401 || status === 403
              ? "forbidden"
              : status === 404
                ? "disabled"
                : "unavailable",
        });
      });
    return () => controller.abort();
  }, [key, authorized]);

  function refresh() {
    const now = new Date();
    if (activeQuarterRange) {
      setQuarterRange({ ...rangeQuery("quarter", now), bucket: activeQuarterRange.bucket });
      setRevenueOrdersOffset(0);
      setRevision((value) => value + 1);
      return;
    }
    if (activeCustomRange) {
      const query = revenueCalendarRange(
        activeCustomRange.dates,
        activeCustomRange.query.bucket,
        now,
      );
      if (typeof query === "string") {
        setCustomError(query);
        return;
      }
      setCustomRange({ ...activeCustomRange, query });
      setRevenueOrdersOffset(0);
      setRevision((value) => value + 1);
      return;
    }
    const nextV2 = rangeQuery(rangePreset, now);
    const operationalPreset = operationalPresetOf(rangePreset);
    const nextOperational = rangeQuery(operationalPreset, now);
    setV2Base(nextV2);
    setWindowRange({ from: nextOperational.from, to: nextOperational.to });
    setRevision((value) => value + 1);
  }

  const showable =
    visible?.kind === "ready" ? visible.data.metrics.filter((item) => labels[item.id]) : [];
  const sections = categories
    .map(([category, title]) => ({
      category,
      title,
      shown: showable.filter((item) => item.category === category),
    }))
    .filter((section) => section.shown.length > 0);
  const measured = showable.filter((item) => item.availability === "available").length;
  const tabs = [
    ...sections.map((section) => ({
      id: section.category as string,
      title: section.title,
      total: section.shown.length,
      measured: section.shown.filter((item) => item.availability === "available").length,
    })),
    ...(sections.length > 0
      ? [{ id: "merchant-list", title: "Theo cửa hàng", total: 0, measured: null }]
      : []),
  ];
  const active = tabs.some((item) => item.id === tab) ? tab : (tabs[0]?.id ?? "");
  const livestreamNow = livestreamNowFromOverview(overviewState);

  const legacyMetric = (id: string): OverviewOperations["failedRuns"] => {
    if (!visible || visible.kind === "loading") return { availability: "loading", value: null };
    if (visible.kind !== "ready")
      return {
        availability:
          visible.kind === "forbidden"
            ? "forbidden"
            : visible.kind === "disabled"
              ? "unsupported"
              : "unavailable",
        value: null,
      };
    const found = visible.data.metrics.find((item) => item.id === id);
    return found
      ? { availability: found.availability, value: found.value }
      : { availability: "unknown", value: null };
  };
  const operations: OverviewOperations = {
    successfulLives: legacyMetric("successful_lives"),
    failedRuns: legacyMetric("terminal_failed"),
    stuckSessions: legacyMetric("stuck_session_count"),
  };

  if (!authorized) {
    return (
      <main className="platform-admin platform-admin--login" data-theme={resolvedTheme}>
        <a className="platform-admin__skip-link" href="#admin-content">
          {"Chuy\u1EC3n \u0111\u1EBFn n\u1ED9i dung ch\u00EDnh"}
        </a>
        <section
          id="admin-content"
          tabIndex={-1}
          className="platform-admin__login"
          aria-labelledby="admin-login"
        >
          <a href="/" className="platform-admin__brand">
            <img
              className="lv-logo-mark"
              src={liventoLogo(resolvedTheme)}
              alt=""
              width={28}
              height={36}
            />
            <span>LIVENTO</span>
          </a>
          <AdminThemeControl theme={resolvedTheme} onChange={changeTheme} />
          <h1 id="admin-login">Đăng nhập quản trị hệ thống</h1>
          <p className="platform-admin__lede">
            Bảng theo dõi nội bộ. Quyền cửa hàng không mở được trang này.
          </p>
          {token && (
            <p className="platform-admin__alert" role="alert">
              <TriangleAlert aria-hidden="true" size={16} />
              Phiên quản trị đã hết hạn hoặc không có quyền quản trị.
            </p>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitting(true);
              void signIn(email.trim(), password).then(() => {
                setPassword("");
                setSubmitting(false);
              });
            }}
          >
            <label htmlFor="admin-email">Email quản trị</label>
            <input
              id="admin-email"
              type="email"
              autoComplete="username"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-describedby={loginError ? "admin-login-error" : undefined}
              required
            />
            <label htmlFor="admin-password">Mật khẩu</label>
            <div className="platform-admin__password">
              <input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                maxLength={72}
                spellCheck={false}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-describedby={loginError ? "admin-login-error" : undefined}
                required
              />
              <button
                type="button"
                className="platform-admin__icon-button"
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? (
                  <EyeOff aria-hidden="true" size={18} />
                ) : (
                  <Eye aria-hidden="true" size={18} />
                )}
              </button>
            </div>
            <div id="admin-login-error" aria-live="polite">
              {loginError === "bad" && (
                <p className="platform-admin__alert" role="alert">
                  <TriangleAlert aria-hidden="true" size={16} />
                  Email hoặc mật khẩu không đúng.
                </p>
              )}
              {loginError === "limited" && (
                <p className="platform-admin__alert" role="alert">
                  <TriangleAlert aria-hidden="true" size={16} />
                  Đã thử sai quá nhiều lần. Vui lòng thử lại sau 1 phút.
                </p>
              )}
              {loginError === "down" && (
                <p className="platform-admin__alert" role="alert">
                  <TriangleAlert aria-hidden="true" size={16} />
                  Đăng nhập quản trị chưa khả dụng. Vui lòng thử lại sau.
                </p>
              )}
            </div>
            <button type="submit" className="platform-admin__primary" disabled={submitting}>
              {submitting ? "Đang đăng nhập…" : "Mở bảng theo dõi"}
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <div className="platform-admin platform-admin--authenticated" data-theme={resolvedTheme}>
      <a className="platform-admin__skip-link" href="#admin-content">
        {"Chuy\u1EC3n \u0111\u1EBFn n\u1ED9i dung ch\u00EDnh"}
      </a>
      <div className="platform-admin__bar" inert={navDrawer.modal}>
        {mock ? (
          <aside className="platform-admin__mock-banner" role="note" aria-label="Local preview">
            <details>
              {/* D??? LI???U M???U ??? LOCAL PREVIEW */}
              <summary>
                <strong>DỮ LIỆU MẪU — LOCAL PREVIEW</strong>
              </summary>
              <p>Local sample data only. No production API requests or backend verification.</p>
            </details>
          </aside>
        ) : null}
        <header className="platform-admin__header">
          <button
            type="button"
            ref={navDrawer.triggerRef}
            className="platform-admin__menu-button"
            aria-label="Mở menu quản trị"
            aria-expanded={navDrawer.open}
            aria-controls="admin-navigation-panel"
            onClick={navDrawer.openDrawer}
          >
            <Menu aria-hidden="true" size={22} />
          </button>
          <a href="/" className="platform-admin__brand">
            <img
              className="lv-logo-mark"
              src={liventoLogo(resolvedTheme)}
              alt=""
              width={25}
              height={32}
            />
            <span>LIVENTO</span>
          </a>
          <div className="platform-admin__title">
            <h1>Quản trị hệ thống</h1>
            <p>Bảng theo dõi nội bộ</p>
          </div>
          <div className="platform-admin__header-actions">
            <AdminThemeControl theme={resolvedTheme} onChange={changeTheme} />
            <button
              type="button"
              disabled={mock}
              title={mock ? "Chế độ xem thử không có phiên quản trị thật để đăng xuất" : undefined}
              className="platform-admin__ghost"
              onClick={() => {
                if (mock) return;
                sessionLifecycle.current.generation += 1;
                creds.current = null;
                platformSession.set("");
              }}
            >
              <LogOut aria-hidden="true" size={16} />
              Đăng xuất quản trị
            </button>
          </div>
        </header>
        <div className="platform-admin__filters">
          <label>
            Khoảng thời gian
            <select
              value={revenuePeriodPreset}
              onChange={(event) =>
                changeRangePreset(event.target.value as RevenueRangePreset | "custom")
              }
            >
              <optgroup label="Tính lùi từ bây giờ">
                <option value="day">24 giờ qua</option>
                <option value="7d">7 ngày qua</option>
                <option value="31d">31 ngày qua</option>
                <option value="12m" disabled={operationalView(activeView)}>
                  12 tháng qua
                </option>
              </optgroup>
              <optgroup label="Theo lịch (giờ Việt Nam)">
                <option value="today">Hôm nay</option>
                <option value="week">Tuần này (từ thứ Hai)</option>
                <option value="month">Tháng này</option>
                {activeView === "revenue" ? <option value="quarter">Quý này</option> : null}
                {activeView === "revenue" ? <option value="custom">Tùy chọn ngày</option> : null}
                <option value="year" disabled={operationalView(activeView)}>
                  Năm nay
                </option>
              </optgroup>
            </select>
          </label>
          <label>
            Nhóm theo
            <select
              value={revenueRange.bucket}
              aria-describedby="admin-bucket-help"
              onChange={(event) => changeBucket(event.target.value as AdminBucket)}
            >
              <option value="day">Ngày</option>
              <option value="week">Tuần</option>
              <option value="month">Tháng</option>
              <option value="year">Năm</option>
            </select>
          </label>
          <p className="platform-admin__explanation" id="admin-bucket-help">
            Mỗi cột tính theo lịch giờ Việt Nam; cột đầu và cột cuối có thể chỉ là một phần của
            ngày, tuần, tháng hoặc năm. Chỉ đọc tối đa 366 ngày một lần, nên chưa so sánh nhiều năm.
          </p>
          <button type="button" className="platform-admin__ghost" onClick={refresh}>
            <RefreshCw aria-hidden="true" size={16} />
            Tải lại dữ liệu
          </button>
        </div>
        {activeView === "revenue" && customDraft ? (
          <div className="platform-admin__revenue-period">
            <form
              className="platform-admin__filters"
              aria-label="Khoảng ngày doanh thu"
              aria-describedby="admin-revenue-period-help"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                applyCustomRevenueRange();
              }}
            >
              {(["start", "end"] as const).map((field) => (
                <label key={field}>
                  {field === "start" ? "Từ ngày" : "Đến hết ngày"}
                  <input
                    type="date"
                    lang="vi"
                    required
                    min="0001-01-01"
                    max={new Date(Date.now() + vietnamOffsetMs).toISOString().slice(0, 10)}
                    value={customDraft[field]}
                    aria-invalid={Boolean(customError)}
                    aria-describedby={customError ? "admin-revenue-period-error" : undefined}
                    onChange={(event) => {
                      setCustomDraft({ ...customDraft, [field]: event.target.value });
                      setCustomError("");
                    }}
                  />
                </label>
              ))}
              <button type="submit" className="platform-admin__primary">
                Áp dụng
              </button>
            </form>
            <p id="admin-revenue-period-help" className="platform-admin__explanation">
              Chọn tối đa 366 ngày theo giờ Việt Nam. Dữ liệu hôm nay tính đến thời điểm áp dụng
              hoặc tải lại.
            </p>
            <p role="status" className="platform-admin__explanation">
              {activeCustomRange
                ? `Đang xem từ ${activeCustomRange.dates.start.split("-").reverse().join("/")} đến hết ngày ${activeCustomRange.dates.end.split("-").reverse().join("/")}.`
                : "Dữ liệu vẫn hiển thị theo khoảng trước đó cho đến khi áp dụng."}
            </p>
            {customError ? (
              <p id="admin-revenue-period-error" role="alert">
                {customError}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
      <AdminNavigation
        active={activeView}
        items={menuItems}
        onChange={changeAdminView}
        theme={resolvedTheme}
        drawer={navDrawer}
      />
      <main
        ref={adminContentRef}
        id="admin-content"
        tabIndex={-1}
        className="platform-admin__body"
        inert={navDrawer.modal}
      >
        <p className="platform-admin__sr-only" role="status" aria-live="polite">
          Khu vực quản trị: {activeNavigationLabel}
        </p>
        <div className="platform-admin__view" key={navigationOwner(activeView)}>
          {activeView === "overview" ? (
            <>
              <OverviewView
                sources={{
                  revenue: revenueState,
                  overview: overviewState,
                  web: webState,
                  studio: studioState,
                  realtime: realtimeState,
                  feedback: feedbackState,
                  livestreamNow,
                  operations,
                }}
                range={v2Range}
                clockMs={clock}
                activity={
                  realtimeState.kind === "ready" ? (
                    <RealtimeView
                      state={realtimeState}
                      livestreamNow={livestreamNow}
                      clockMs={clock}
                    />
                  ) : null
                }
              />
              <section
                className="platform-admin__legacy-detail"
                aria-labelledby="admin-legacy-title"
              >
                <h2 id="admin-legacy-title">Chi tiết vận hành</h2>
                {operationalPresetOf(rangePreset) !== rangePreset ? (
                  <p className="platform-admin__explanation">
                    Chi tiết vận hành bên dưới dùng 31 ngày gần nhất để giữ đúng giới hạn nguồn dữ
                    liệu vận hành.
                  </p>
                ) : null}
                {sections.length > 0 && (
                  <div
                    className="platform-admin__tabs"
                    role="tablist"
                    aria-label="Nhóm chỉ số vận hành"
                    onKeyDown={(event) => {
                      const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
                      if (!keys.includes(event.key)) return;
                      event.preventDefault();
                      const at = tabs.findIndex((item) => item.id === active);
                      const next =
                        event.key === "Home"
                          ? 0
                          : event.key === "End"
                            ? tabs.length - 1
                            : (at + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) %
                              tabs.length;
                      setTab(tabs[next].id);
                      document.getElementById(`admin-tab-${tabs[next].id}`)?.focus();
                    }}
                  >
                    {tabs.map((item) => (
                      <button
                        key={item.id}
                        id={`admin-tab-${item.id}`}
                        type="button"
                        role="tab"
                        aria-selected={item.id === active}
                        aria-controls={`admin-${item.id}`}
                        tabIndex={item.id === active ? 0 : -1}
                        onClick={() => setTab(item.id)}
                      >
                        {item.title}
                        {item.measured !== null && (
                          <>
                            <span aria-hidden="true">
                              {item.measured}/{item.total}
                            </span>
                            <span className="platform-admin__sr-only">
                              đã đo {item.measured} trên {item.total}
                            </span>
                          </>
                        )}
                      </button>
                    ))}
                  </div>
                )}
                {!visible || visible.kind === "loading" ? (
                  <>
                    <p className="platform-admin__notice" role="status">
                      Đang tải dữ liệu hệ thống…
                    </p>
                    <div className="platform-admin__skeleton" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                      <span />
                    </div>
                  </>
                ) : visible.kind !== "ready" ? (
                  <section className="platform-admin__notice" role="alert">
                    <h2>
                      {visible.kind === "forbidden"
                        ? "Không có quyền truy cập"
                        : visible.kind === "disabled"
                          ? "Bảng quản trị chưa được bật"
                          : "Dữ liệu tạm thời không khả dụng"}
                    </h2>
                    <p>
                      {visible.kind === "forbidden"
                        ? "Mã truy cập chưa được phép đọc hệ thống. Hãy đăng xuất và xác thực lại."
                        : visible.kind === "disabled"
                          ? "Người vận hành cần bật dịch vụ quản trị hệ thống."
                          : "Chưa thể xác minh số liệu. Hãy tải lại sau."}
                    </p>
                  </section>
                ) : (
                  <>
                    <div className="platform-admin__scope">
                      <p>
                        Phạm vi đo:{" "}
                        <strong>
                          {
                            { local: "Local", dev: "Phát triển", real: "Dịch vụ thật" }[
                              visible.data.measurement_scope
                            ]
                          }
                        </strong>
                        <br />
                        {datetime(visible.data.window.from)} – {datetime(visible.data.window.to)}{" "}
                        (giờ Việt Nam)
                        <br />
                        Cập nhật lúc {datetime(visible.data.generated_at)}
                      </p>
                      <p className="platform-admin__coverage">
                        Đã đo được {measured} trên {showable.length} chỉ số. Chỉ số chưa có nguồn đo
                        hiển thị là chưa có dữ liệu, không phải bằng 0.
                      </p>
                    </div>
                    {clock - Date.parse(visible.data.generated_at) > 60000 && (
                      <p className="platform-admin__stale" role="status">
                        <TriangleAlert aria-hidden="true" size={16} />
                        Dữ liệu đã cũ. Tải lại để xác minh trạng thái hiện tại.
                      </p>
                    )}
                    <div className="platform-admin__panels">
                      {sections.map(({ category, title, shown }) => {
                        const known = shown.filter((item) => item.availability === "available");
                        const missing = shown.filter((item) => item.availability !== "available");
                        return (
                          <section
                            key={category}
                            className={`platform-admin__section platform-admin__section--${category}`}
                            role="tabpanel"
                            aria-labelledby={`admin-tab-${category}`}
                            id={`admin-${category}`}
                            hidden={active !== category}
                          >
                            <h3>{title}</h3>
                            {category === "business" && (
                              <p className="platform-admin__explanation">
                                Phút, kết quả thực thi và cohort có phạm vi đo riêng. Ước tính dùng
                                giá và chi phí cấu hình; không xác nhận doanh thu đã thanh toán.
                              </p>
                            )}
                            {known.length > 0 && <Metrics items={known} />}
                            {missing.length > 0 && (
                              <details
                                className="platform-admin__missing"
                                open={known.length === 0 || undefined}
                              >
                                <summary>
                                  {known.length === 0
                                    ? `${missing.length} chỉ số chưa có dữ liệu`
                                    : `Còn ${missing.length} chỉ số chưa có dữ liệu`}
                                </summary>
                                <Metrics items={missing} />
                              </details>
                            )}
                            {category === "money" && (
                              <section
                                className="platform-admin__estimates"
                                aria-labelledby="admin-cost-inputs"
                              >
                                <h3 id="admin-cost-inputs">
                                  Ước tính cấu hình (không phải chi phí thực tế)
                                </h3>
                                <p className="platform-admin__explanation">
                                  Do người vận hành nhập; chỉ dùng cho ước tính kinh doanh. Chi phí
                                  thực tế và biên lợi nhuận đã thanh toán cần nguồn đo riêng.
                                </p>
                                <dl className="platform-admin__metrics">
                                  {visible.data.cost_inputs.map((item) => (
                                    <div
                                      key={item.provider}
                                      className="platform-admin__metric platform-admin__estimate"
                                      data-cost-input={item.provider}
                                      data-availability={item.availability}
                                    >
                                      <dt>
                                        {costLabels[item.provider]} <em>ước tính cấu hình</em>
                                      </dt>
                                      <dd>
                                        {item.availability === "available" ? (
                                          <>
                                            <strong>
                                              {new Intl.NumberFormat("vi-VN", {
                                                maximumFractionDigits: 6,
                                              }).format(item.value!)}
                                            </strong>
                                            <span className="platform-admin__unit">USD/phút</span>
                                          </>
                                        ) : (
                                          <strong>Chưa có dữ liệu</strong>
                                        )}
                                      </dd>
                                      <dd className="platform-admin__explanation">
                                        {item.availability === "available"
                                          ? "Giá trị do người vận hành cấu hình, không phải chi tiêu đã quan sát."
                                          : "Chưa cấu hình đầu vào chi phí này."}
                                      </dd>
                                    </div>
                                  ))}
                                </dl>
                              </section>
                            )}
                            {category === "business" &&
                              !!visible.data.business_top_merchants?.length && (
                                <section
                                  aria-labelledby="admin-top-merchants"
                                  className="platform-admin__top-merchants"
                                >
                                  <h3 id="admin-top-merchants">5 cửa hàng dùng nhiều phút nhất</h3>
                                  <p className="platform-admin__explanation">
                                    Mã cửa hàng và phút ghi nợ trong kỳ, trước hiệu chỉnh.
                                  </p>
                                  <ol>
                                    {visible.data.business_top_merchants.map((merchant) => (
                                      <li key={merchant.merchant_id}>
                                        <code>{merchant.merchant_id}</code>
                                        <strong>
                                          {new Intl.NumberFormat("vi-VN", {
                                            maximumFractionDigits: 2,
                                          }).format(merchant.minutes)}{" "}
                                          phút
                                        </strong>
                                      </li>
                                    ))}
                                  </ol>
                                </section>
                              )}
                          </section>
                        );
                      })}
                    </div>
                    <section
                      className="platform-admin__section platform-admin__merchants"
                      role="tabpanel"
                      aria-labelledby="admin-tab-merchant-list"
                      id="admin-merchant-list"
                      hidden={active !== "merchant-list"}
                    >
                      <h2>Phiên theo cửa hàng</h2>
                      <label className="platform-admin__perpage">
                        Cửa hàng mỗi trang
                        <select
                          value={limit}
                          onChange={(event) => {
                            setLimit(Number(event.target.value));
                            setOffset(0);
                          }}
                        >
                          <option value={25}>25</option>
                          <option value={50}>50</option>
                          <option value={100}>100</option>
                        </select>
                      </label>
                      {visible.data.merchants.items.length === 0 ? (
                        <p className="platform-admin__empty">
                          Không có cửa hàng trong trang dữ liệu này.
                        </p>
                      ) : (
                        <div
                          className="platform-admin__table-wrap"
                          tabIndex={0}
                          role="region"
                          aria-label="Bảng phiên theo cửa hàng"
                        >
                          <table>
                            <thead>
                              <tr>
                                <th scope="col">Mã cửa hàng</th>
                                <th scope="col">Số phiên</th>
                                <th scope="col">Biên lợi nhuận</th>
                              </tr>
                            </thead>
                            <tbody>
                              {visible.data.merchants.items.map((item) => (
                                <tr key={item.merchant_id}>
                                  <th scope="row">
                                    <code>{item.merchant_id}</code>
                                  </th>
                                  <td
                                    data-label="Số phiên"
                                    data-availability={item.sessions.availability}
                                  >
                                    <MetricValue metric={item.sessions} />
                                  </td>
                                  <td
                                    data-label="Biên lợi nhuận"
                                    data-availability={item.margin.availability}
                                  >
                                    <MetricValue metric={item.margin} />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                      <nav className="platform-admin__pagination" aria-label="Trang cửa hàng">
                        <button
                          type="button"
                          className="platform-admin__ghost"
                          disabled={offset === 0}
                          onClick={() => setOffset(Math.max(0, offset - limit))}
                        >
                          Trang trước
                        </button>
                        <span>Trang {Math.floor(offset / limit) + 1}</span>
                        <button
                          type="button"
                          className="platform-admin__ghost"
                          disabled={!visible.data.merchants.has_more || offset + limit > 10000}
                          onClick={() => setOffset(offset + limit)}
                        >
                          Trang sau
                        </button>
                      </nav>
                    </section>
                  </>
                )}
              </section>
            </>
          ) : null}
          {activeView === "customer-care" ||
          activeView === "feedback" ||
          activeView === "survey" ? (
            <section aria-label="Chăm sóc khách hàng">
              <AdminTabs
                prefix="admin-care"
                label="Chăm sóc khách hàng"
                tabs={careTabs}
                active={activeView}
                onChange={changeCareTab}
              />
              <div
                role="tabpanel"
                id={`admin-care-panel-${activeView}`}
                aria-labelledby={`admin-care-tab-${activeView}`}
              >
                {activeView === "customer-care" ? (
                  mock ? (
                    <AdminState kind="disabled" />
                  ) : (
                    <CustomerCareView key={token} token={token} revision={revision} />
                  )
                ) : null}
                {activeView === "feedback" ? (
                  <FeedbackView
                    summary={feedbackState}
                    page={feedbackPageState}
                    filters={feedbackFilters}
                    onFiltersChange={changeFeedbackFilters}
                    onPageChange={setFeedbackOffset}
                    onRetry={refresh}
                  />
                ) : null}
                {activeView === "survey" ? (
                  <SurveyContactsPanel
                    state={overviewState}
                    contacts={surveyState}
                    selection={surveySelection}
                    onSelectionChange={changeSurveySelection}
                    onPageChange={setSurveyOffset}
                    onRetry={refresh}
                    studioReady={capable.includes("studio-usage")}
                  />
                ) : null}
              </div>
            </section>
          ) : null}
          {activeView === "revenue" ? (
            <RevenueView
              state={revenueState}
              orders={revenueOrdersState}
              orderCommands={orderCommandsApi}
              onOrdersChanged={refresh}
              plans={revenuePlansState}
              planFilter={paidTimeAvailable ? revenuePlanFilter : undefined}
              onPlanFilterChange={paidTimeAvailable ? changeRevenuePlanFilter : undefined}
              orderFilters={revenueOrdersFilters}
              onOrderFiltersChange={changeRevenueOrdersFilters}
              onOrderPageChange={setRevenueOrdersOffset}
              orderTimeBasis={revenueOrdersBasis}
              paidTimeAvailable={paidTimeAvailable}
              onOrderTimeBasisChange={changeRevenueOrdersBasis}
              onRetry={refresh}
            />
          ) : null}
          {activeView === "media-orders" ? (
            <MediaOrdersView token={token} api={mediaOrdersApi} preview={Boolean(mock)} />
          ) : null}
          {activeView === "users" ? (
            <UsersView
              state={overviewState}
              directory={usersState}
              filters={userFilters}
              onFiltersChange={changeUserFilters}
              onPageChange={setUserOffset}
              onSelectCustomer={(id, opener) => {
                customerOpener.current = opener ?? null;
                setSelectedCustomer(id);
              }}
            />
          ) : null}
          {activeView === "users" && selectedCustomer ? (
            <CustomerDetailPanel
              key={`${token}|${selectedCustomer}`}
              customerId={selectedCustomer}
              api={customerDetailApi}
              onClose={() => {
                const opener = customerOpener.current;
                setSelectedCustomer("");
                // Give the keyboard user their place back on the customer they opened.
                window.setTimeout(() => {
                  if (opener?.isConnected) opener.focus();
                }, 0);
              }}
              onOpenCredit={(tenant) => {
                setCreditTenant(tenant);
                changeAdminView("credit-costs");
              }}
            />
          ) : null}
          {activeView === "merchants" ? (
            <MerchantsView state={merchantsState} onPageChange={setMerchantOffset} />
          ) : null}
          {activeView === "web-analytics" ? (
            <WebAnalyticsView state={webState} onRetry={refresh} />
          ) : null}
          {activeView === "studio-usage" ? <ProductUsageView state={studioState} /> : null}
          {activeView === "geography" ? <GeographyView state={geographyState} /> : null}
          {activeView === "livestream" ? (
            <LivestreamOperationsView state={legacyOperationalState} />
          ) : null}
          {activeView === "ai-quality" ? <AIQualityView state={legacyOperationalState} /> : null}
          {activeView === "credit-costs" ? (
            <CreditCostsView
              state={legacyOperationalState}
              token={token}
              preview={Boolean(mock)}
              initialTenant={creditTenant}
              sessionCosts={
                <SessionCostsSection
                  token={token}
                  mock={Boolean(mock)}
                  window={windowRange}
                  revision={revision}
                />
              }
            />
          ) : null}
          {activeView === "cost-tenants" ? (
            <TenantCostsSection
              key={token}
              token={token}
              mock={Boolean(mock)}
              window={windowRange}
              revision={revision}
            />
          ) : null}
          {activeView === "data-quality" ? <DataQualityView state={dataQualityState} /> : null}
          {activeView === "notifications" ? (
            <section aria-labelledby="admin-notifications-title">
              <h2 id="admin-notifications-title">Thông báo</h2>
              <CommunicationsPanel state={communicationsState} />
            </section>
          ) : null}
          {activeView === "authoring-settings" ? (
            <ErrorBoundary label="Cấu hình kịch bản">
              <AuthoringSettingsView key={token} token={token} mock={Boolean(mock)} />
            </ErrorBoundary>
          ) : null}
          {activeView === "authoring-settings" ? (
            <ErrorBoundary label="Trạng thái tính năng">
              <SystemFlagsView key={token} token={token} mock={Boolean(mock)} />
            </ErrorBoundary>
          ) : null}
          {activeView === "avatars" ? (
            <ErrorBoundary label="Avatar">
              <AvatarsView key={token} token={token} mock={Boolean(mock)} />
            </ErrorBoundary>
          ) : null}
          {activeView === "live-sessions" ? (
            <ErrorBoundary label="Phiên live treo">
              <LiveSessionsView key={token} token={token} mock={Boolean(mock)} />
            </ErrorBoundary>
          ) : null}
          {activeView === "tts-endpoint" ? (
            <ErrorBoundary label="Máy chủ giọng nói">
              <TtsEndpointView key={token} token={token} mock={Boolean(mock)} />
            </ErrorBoundary>
          ) : null}
          {activeView === "account" ? (
            <ErrorBoundary label="Mật khẩu quản trị">
              <AdminAccountView key={token} token={token} mock={Boolean(mock)} />
            </ErrorBoundary>
          ) : null}
          {activeView === "plans" ? (
            <ErrorBoundary label="Gói">
              <PlansView key={token} token={token} api={plansApi} preview={Boolean(mock)} />
            </ErrorBoundary>
          ) : null}
          {activeView === "audit-rows" ? (
            <ErrorBoundary label="Nhật ký chi tiết">
              <AuditRowsView
                key={token}
                preview={Boolean(mock)}
                load={(query, signal) =>
                  mock ? mockAuditRows(query) : readAuditRows(token, query, signal)
                }
              />
            </ErrorBoundary>
          ) : null}
          {activeView === "audit-security" ? (
            <AuditSecurityView state={auditState} onPageChange={setAuditOffset} />
          ) : null}
        </div>
      </main>
    </div>
  );
}
