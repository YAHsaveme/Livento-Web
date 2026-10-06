import { useEffect, useState, useSyncExternalStore } from "react";
import { PlatformReadError, readDashboard } from "./client";
import { hasPlatformClaim, platformSession, platformTokenExpiresAt } from "./session";
import {
  metricValue,
  queryString,
  type Category,
  type CostInput,
  type Dashboard,
  type Metric,
} from "./contracts";
import "./platform-admin.scss";

const categories: [Category, string][] = [
  ["operations", "Vận hành"],
  ["live_quality", "Chất lượng livestream"],
  ["ai_quality", "Chất lượng AI"],
  ["money", "Live Credit và chi phí"],
  ["merchants", "Doanh nghiệp"],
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
  live_credit_minutes_sold: "Phút Live Credit đã bán",
  live_credit_minutes_used: "Phút Live Credit đã dùng ròng",
  live_credit_minutes_refunded: "Phút Live Credit hoàn lại",
  live_credit_adjustments: "Điều chỉnh Live Credit",
  provider_cost_per_live_minute: "Chi phí dịch vụ mỗi phút live",
  margin: "Biên lợi nhuận",
  active_merchants: "Doanh nghiệp có phiên được tạo trong khoảng đã chọn",
  onboarding_completion: "Hoàn tất thiết lập",
  viewers: "Người xem",
  comments: "Bình luận",
};
const reasons: Record<string, string> = {
  late_evidence_correction: "Hiệu chỉnh bằng chứng đến muộn",
  media_evidence_mismatch: "Bằng chứng media chưa khớp",
  missing_corroboration: "Thiếu bằng chứng đối chiếu",
  end_not_after_start: "Thời điểm kết thúc chưa hợp lệ",
  unbilled_missing_evidence: "Chưa tính phí do thiếu bằng chứng",
  redacted_other: "Lý do khác đã ẩn chi tiết",
  normal_end: "Kết thúc bình thường",
  merchant_emergency_end: "Doanh nghiệp dừng khẩn cấp",
  entitlement_exhausted: "Hết Live Credit",
  pre_live_cancel: "Hủy trước khi lên sóng",
  execution_failed: "Thực thi lỗi",
  runtime_lost: "Mất runtime",
  runtime_error: "Runtime lỗi",
  platform_failed: "Nền tảng lỗi",
  media_failed: "Media lỗi",
  cleanup_failed: "Thu dọn lỗi",
  safety_failed: "Bảo vệ lỗi",
  control_lost: "Mất điều khiển",
};
const explanations: Record<string, string> = {
  live_sessions_now: "Theo trạng thái kinh doanh; chưa chứng minh tín hiệu phát bên ngoài.",
  orphan_egress_count: "Theo bản ghi chưa đóng; chưa chứng minh luồng còn phát.",
  live_credit_minutes_used:
    "Ghi nợ trừ tín dụng hiệu chỉnh được ghi trong khoảng đã chọn; có thể âm khi sửa kỳ trước.",
  live_credit_minutes_refunded: "Hiệu chỉnh Live Credit không chứng minh hoàn tiền.",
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
  credit_grants_do_not_prove_paid_sales:
    "Cấp Live Credit chưa chứng minh khách hàng đã thanh toán.",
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
function datetime(value: string) {
  return new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}
function timeWindow(hours: number) {
  const now = Date.now();
  return { from: new Date(now - hours * 3600000).toISOString(), to: new Date(now).toISOString() };
}

export function PlatformAdminDashboard() {
  const token = useSyncExternalStore(platformSession.subscribe, platformSession.read);
  const [clock, setClock] = useState(Date.now());
  const authorized = hasPlatformClaim(token, clock);
  const [credential, setCredential] = useState("");
  const [loginError, setLoginError] = useState(false);
  const [hours, setHours] = useState(24);
  const [windowRange, setWindowRange] = useState(() => timeWindow(24));
  const [offset, setOffset] = useState(0);
  const [limit, setLimit] = useState(25);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<ReadState | null>(null);
  const query = { ...windowRange, limit, offset };
  const key = `${token}|${queryString(query)}|${revision}`;
  const visible = authorized && state?.key === key ? state : null;

  useEffect(() => {
    const interval = window.setInterval(() => setClock(Date.now()), 10000);
    return () => window.clearInterval(interval);
  }, []);
  useEffect(() => {
    if (!token || !hasPlatformClaim(token)) return;
    const timer = window.setTimeout(
      () => setClock(Date.now()),
      Math.min(2147483647, Math.max(0, platformTokenExpiresAt(token) - Date.now())),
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
          platformSession.read() === token &&
          hasPlatformClaim(token)
        )
          setState({ key, kind: "ready", data });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || platformSession.read() !== token) return;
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
    setWindowRange(timeWindow(hours));
    setRevision((value) => value + 1);
  }

  return (
    <main className="platform-admin">
      <header className="platform-admin__header">
        <div>
          <a href="/" className="platform-admin__brand">
            LIVENTO
          </a>
          <h1>Quản trị hệ thống</h1>
          <p>Bảng theo dõi nội bộ · Chỉ đọc</p>
        </div>
        {token && (
          <button type="button" onClick={() => platformSession.set("")}>
            Đăng xuất quản trị
          </button>
        )}
      </header>
      {!authorized ? (
        <section className="platform-admin__notice" aria-labelledby="admin-login">
          <h2 id="admin-login">Đăng nhập quản trị hệ thống</h2>
          <p>
            Sử dụng mã truy cập do người vận hành cấp. Quyền doanh nghiệp không mở được trang này.
          </p>
          {token && <p role="alert">Không có quyền quản trị hoặc mã truy cập đã hết hạn.</p>}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!hasPlatformClaim(credential.trim())) {
                setLoginError(true);
                return;
              }
              setLoginError(false);
              platformSession.set(credential);
              setCredential("");
              setOffset(0);
            }}
          >
            <label htmlFor="admin-credential">Mã truy cập quản trị</label>
            <input
              id="admin-credential"
              type="password"
              autoComplete="off"
              maxLength={8192}
              spellCheck={false}
              value={credential}
              onChange={(event) => setCredential(event.target.value)}
              required
            />
            {loginError && <p role="alert">Mã truy cập không có quyền quản trị hoặc đã hết hạn.</p>}
            <button type="submit">Mở bảng theo dõi</button>
          </form>
        </section>
      ) : (
        <>
          <div className="platform-admin__filters">
            <label>
              Khoảng thời gian
              <select
                value={hours}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setHours(value);
                  setWindowRange(timeWindow(value));
                  setOffset(0);
                }}
              >
                <option value={24}>24 giờ qua</option>
                <option value={168}>7 ngày qua</option>
                <option value={744}>31 ngày qua</option>
              </select>
            </label>
            <label>
              Doanh nghiệp mỗi trang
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
            <button type="button" onClick={refresh}>
              Tải lại dữ liệu
            </button>
          </div>
          <div aria-live="polite">
            {!visible || visible.kind === "loading" ? (
              <p className="platform-admin__notice" role="status">
                Đang tải dữ liệu hệ thống…
              </p>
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
                <p className="platform-admin__scope">
                  Phạm vi đo:{" "}
                  <strong>
                    {
                      { local: "Local", dev: "Phát triển", real: "Dịch vụ thật" }[
                        visible.data.measurement_scope
                      ]
                    }
                  </strong>
                  <br />
                  {datetime(visible.data.window.from)} – {datetime(visible.data.window.to)} (giờ
                  Việt Nam)
                  <br />
                  Cập nhật lúc {datetime(visible.data.generated_at)}
                </p>
                {clock - Date.parse(visible.data.generated_at) > 60000 && (
                  <p className="platform-admin__stale" role="status">
                    Dữ liệu đã cũ. Tải lại để xác minh trạng thái hiện tại.
                  </p>
                )}
                {categories.map(([category, title]) => (
                  <section
                    key={category}
                    className="platform-admin__section"
                    aria-labelledby={`admin-${category}`}
                  >
                    <h2 id={`admin-${category}`}>{title}</h2>
                    <dl className="platform-admin__metrics">
                      {visible.data.metrics
                        .filter((item) => item.category === category && labels[item.id])
                        .map((item) => (
                          <div key={item.id} className="platform-admin__metric">
                            <dt>{labels[item.id]}</dt>
                            <dd>
                              <MetricValue metric={item} />
                            </dd>
                            {(measurementReasons[item.reason || ""] || explanations[item.id]) && (
                              <p className="platform-admin__explanation">
                                {measurementReasons[item.reason || ""] || explanations[item.id]}
                              </p>
                            )}
                            {item.breakdown &&
                              item.breakdown.some((part) => reasons[part.reason]) && (
                                <ul className="platform-admin__breakdown">
                                  {item.breakdown
                                    .filter((part) => reasons[part.reason])
                                    .map((part) => (
                                      <li key={part.reason}>
                                        {reasons[part.reason]}: {part.value}
                                      </li>
                                    ))}
                                </ul>
                              )}
                          </div>
                        ))}
                    </dl>
                    {category === "money" && (
                      <section
                        className="platform-admin__estimates"
                        aria-labelledby="admin-cost-inputs"
                      >
                        <h3 id="admin-cost-inputs">
                          Ước tính cấu hình (không phải chi phí thực tế)
                        </h3>
                        <p className="platform-admin__explanation">
                          Do người vận hành nhập; không được cộng vào chi phí thực tế và không dùng
                          để tính biên lợi nhuận.
                        </p>
                        <dl className="platform-admin__metrics">
                          {visible.data.cost_inputs.map((item) => (
                            <div
                              key={item.provider}
                              className="platform-admin__metric platform-admin__estimate"
                              data-cost-input={item.provider}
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
                              <p className="platform-admin__explanation">
                                {item.availability === "available"
                                  ? "Giá trị do người vận hành cấu hình, không phải chi tiêu đã quan sát."
                                  : "Chưa cấu hình đầu vào chi phí này."}
                              </p>
                            </div>
                          ))}
                        </dl>
                      </section>
                    )}
                  </section>
                ))}
                <section className="platform-admin__section" aria-labelledby="admin-merchant-list">
                  <h2 id="admin-merchant-list">Phiên theo doanh nghiệp</h2>
                  {visible.data.merchants.items.length === 0 ? (
                    <p>Không có doanh nghiệp trong trang dữ liệu này.</p>
                  ) : (
                    <div className="platform-admin__merchant-list">
                      {visible.data.merchants.items.map((item) => (
                        <article key={item.merchant_id} className="platform-admin__merchant">
                          <h3>
                            Mã doanh nghiệp <span>{item.merchant_id}</span>
                          </h3>
                          <dl>
                            <div>
                              <dt>Số phiên</dt>
                              <dd>
                                <MetricValue metric={item.sessions} />
                              </dd>
                            </div>
                            <div>
                              <dt>Biên lợi nhuận</dt>
                              <dd>
                                <MetricValue metric={item.margin} />
                              </dd>
                            </div>
                          </dl>
                        </article>
                      ))}
                    </div>
                  )}
                  <nav className="platform-admin__pagination" aria-label="Trang doanh nghiệp">
                    <button
                      type="button"
                      disabled={offset === 0}
                      onClick={() => setOffset(Math.max(0, offset - limit))}
                    >
                      Trang trước
                    </button>
                    <span>Trang {Math.floor(offset / limit) + 1}</span>
                    <button
                      type="button"
                      disabled={!visible.data.merchants.has_more || offset + limit > 10000}
                      onClick={() => setOffset(offset + limit)}
                    >
                      Trang sau
                    </button>
                  </nav>
                </section>
              </>
            )}
          </div>
        </>
      )}
    </main>
  );
}
