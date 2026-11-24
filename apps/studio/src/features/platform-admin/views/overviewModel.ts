import { adminFailureSentence } from "../adminFailure.ts";
import type {
  AdminOverviewV2,
  AdminRevenueV2,
  AnalyticsRealtimeV2,
  AnalyticsSurfaceReportV2,
  FeedbackSummaryV2,
  MeasuredValue,
} from "../contracts.ts";
import type { AdminQueryState } from "../useAdminQuery.ts";
import type { AdminUIAvailability } from "../components/metricFormatting.ts";

export type OverviewCardID =
  | "paid_revenue"
  | "paid_transactions"
  | "total_users"
  | "new_users"
  | "studio_active_users"
  | "website_visitors"
  | "studio_online"
  | "livestream_live"
  | "successful_lives"
  | "feedback_count";

export interface OverviewCardModel {
  id: OverviewCardID;
  label: string;
  value: number | null;
  availability: AdminUIAvailability;
  helper: string;
  format?: "vnd";
}

export interface OverviewOperations {
  successfulLives: { availability: AdminUIAvailability; value: number | null };
  failedRuns: { availability: AdminUIAvailability; value: number | null };
  stuckSessions: { availability: AdminUIAvailability; value: number | null };
}

export interface OverviewSources {
  revenue: AdminQueryState<AdminRevenueV2>;
  overview: AdminQueryState<AdminOverviewV2>;
  web: AdminQueryState<AnalyticsSurfaceReportV2>;
  studio: AdminQueryState<AnalyticsSurfaceReportV2>;
  realtime: AdminQueryState<AnalyticsRealtimeV2>;
  feedback: AdminQueryState<FeedbackSummaryV2>;
  livestreamNow: {
    availability: AdminUIAvailability;
    value: number | null;
    reason?: string;
  };
  /** Operational counters from the legacy dashboard; absent means "not loaded", never 0. */
  operations?: OverviewOperations;
}

export interface OverviewModel {
  title: "Tổng quan kinh doanh";
  attentionTitle: "Cần chú ý";
  cards: OverviewCardModel[];
  notices: string[];
}

function queryAvailability<T>(state: AdminQueryState<T>): AdminUIAvailability {
  if (state.kind === "ready") return "available";
  if (state.kind === "loading" || state.kind === "idle") return "loading";
  if (state.kind === "forbidden") return "forbidden";
  if (state.kind === "disabled") return "unsupported";
  return "unavailable";
}

/** Live-now card source: only the verified overview route; an older API without the field stays "unknown". */
export function livestreamNowFromOverview(
  state: AdminQueryState<AdminOverviewV2>,
): OverviewSources["livestreamNow"] {
  if (state.kind === "ready") {
    const m = state.data.live_sessions_now;
    return m
      ? { availability: m.availability, value: m.value, reason: m.reason }
      : { availability: "unknown", value: null, reason: "not_available" };
  }
  const availability = queryAvailability(state);
  return { availability: availability === "unsupported" ? "unknown" : availability, value: null };
}

export function realtimeContextLabel(state: AdminQueryState<AnalyticsRealtimeV2>): string {
  if (state.kind === "ready") {
    const shown = new Date(state.data.now).toLocaleString("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
    });
    return `cập nhật lúc ${shown}`;
  }
  if (state.kind === "loading" || state.kind === "idle") return "đang cập nhật";
  if (state.kind === "forbidden") return "không có quyền xem";
  if (state.kind === "disabled") return "chưa được bật";
  return "tạm thời không khả dụng";
}

function measured(value: MeasuredValue): Pick<OverviewCardModel, "availability" | "value"> {
  return { availability: value.availability, value: value.value };
}

function fromQuery<T>(
  state: AdminQueryState<T>,
  select: (data: T) => Pick<OverviewCardModel, "availability" | "value">,
) {
  return state.kind === "ready"
    ? select(state.data)
    : { availability: queryAvailability(state), value: null };
}

function count(value: number): Pick<OverviewCardModel, "availability" | "value"> {
  return { availability: "available", value };
}

// Studio usage and "online now" depend on a producer that may not exist yet. Only "not found"
// (disabled) means "not there yet"; a 5xx/network failure (unavailable) is a real fault and stays visible.
function producerPending<T>(state: AdminQueryState<T>): boolean {
  return state.kind === "disabled";
}

function sourceNotice<T>(state: AdminQueryState<T>, label: string): string | null {
  if (state.kind === "forbidden") return `Không có quyền xem ${label}.`;
  if (state.kind === "unavailable") return adminFailureSentence(state.failure, label);
  if (state.kind === "disabled")
    return `${label.charAt(0).toUpperCase()}${label.slice(1)} chưa được bật.`;
  return null;
}

export function buildOverviewModel(sources: OverviewSources): OverviewModel {
  const revenue = fromQuery(sources.revenue, (data) => measured(data.paid_revenue_vnd));
  const paidTransactions = fromQuery(sources.revenue, (data) => count(data.paid_count));
  const totalUsers = fromQuery(sources.overview, (data) => count(data.registered_users));
  const newUsers = fromQuery(sources.overview, (data) => count(data.new_users));
  const studioUsers = fromQuery(sources.studio, (data) => measured(data.summary.users));
  const websiteVisitors = fromQuery(sources.web, (data) => measured(data.summary.users));
  const studioOnline = fromQuery(sources.realtime, (data) => measured(data.studio_online_2m));
  const feedbackCount = fromQuery(sources.feedback, (data) => ({
    availability: data.availability === "available" ? "available" : "unknown",
    value: data.availability === "available" ? data.submissions : null,
  }));

  const ops = sources.operations;
  const hideStudio = producerPending(sources.studio);
  const hideOnline = producerPending(sources.realtime);
  const cards: OverviewCardModel[] = [
    {
      id: "paid_revenue",
      label: "Doanh thu đã thanh toán",
      ...revenue,
      format: "vnd",
      helper: "Tiền đã được xác nhận thanh toán trong khoảng thời gian đã chọn.",
    },
    {
      id: "paid_transactions",
      label: "Giao dịch đã thanh toán",
      ...paidTransactions,
      helper: "Số giao dịch đã thanh toán thành công.",
    },
    ...(ops
      ? [
          {
            id: "successful_lives" as const,
            label: "Phiên live thành công",
            ...ops.successfulLives,
            helper: "Lượt phát kết thúc thành công trong khoảng thời gian đã chọn.",
          },
        ]
      : []),
    {
      id: "livestream_live",
      label: "Phiên đang live",
      availability: sources.livestreamNow.availability,
      value: sources.livestreamNow.value,
      helper: "Theo trạng thái kinh doanh; chưa xác nhận tín hiệu phát ra nền tảng.",
    },
    {
      id: "total_users",
      label: "Khách hàng",
      ...totalUsers,
      helper: "Tổng số tài khoản khách hàng đã đăng ký.",
    },
    {
      id: "new_users",
      label: "Khách hàng mới",
      ...newUsers,
      helper: "Tài khoản mới trong khoảng thời gian đã chọn.",
    },
    {
      id: "website_visitors",
      label: "Khách truy cập website",
      ...websiteVisitors,
      helper: "Chỉ tính lượt truy cập đã đồng ý đo lường.",
    },
    {
      id: "feedback_count",
      label: "Góp ý nhận được",
      ...feedbackCount,
      helper: "Góp ý khách hàng gửi trong khoảng thời gian đã chọn.",
    },
    ...(hideStudio
      ? []
      : [
          {
            id: "studio_active_users" as const,
            label: "Khách hàng dùng Studio",
            ...studioUsers,
            helper:
              "Chỉ gồm khách đã đồng ý đo lường Studio và có hoạt động trong khoảng thời gian đã chọn.",
          },
        ]),
    ...(hideOnline
      ? []
      : [
          {
            id: "studio_online" as const,
            label: "Đang dùng Studio",
            ...studioOnline,
            helper: "Khách hàng hoạt động trong 2 phút gần nhất.",
          },
        ]),
  ];

  const primarySources = [
    sources.revenue,
    sources.overview,
    sources.web,
    ...(hideStudio ? [] : [sources.studio]),
    ...(hideOnline ? [] : [sources.realtime]),
    sources.feedback,
  ];
  const notices: string[] = [];
  if (primarySources.some((state) => state.kind === "idle" || state.kind === "loading"))
    notices.push("Đang cập nhật một số số liệu. Kết luận có thể thay đổi sau khi tải xong.");

  for (const notice of [
    sourceNotice(sources.revenue, "doanh thu"),
    sourceNotice(sources.overview, "số liệu khách hàng"),
    sourceNotice(sources.web, "lượt truy cập website"),
    hideStudio ? null : sourceNotice(sources.studio, "mức sử dụng Studio"),
    hideOnline ? null : sourceNotice(sources.realtime, "trạng thái đang dùng Studio"),
    sourceNotice(sources.feedback, "góp ý khách hàng"),
  ])
    if (notice) notices.push(notice);

  if (sources.livestreamNow.availability === "loading")
    notices.push("Đang cập nhật trạng thái live.");
  if (sources.livestreamNow.availability === "forbidden")
    notices.push("Không có quyền xem trạng thái live.");
  if (sources.livestreamNow.availability === "unavailable")
    notices.push("Tạm thời chưa thể xác minh trạng thái live.");

  if (sources.revenue.kind === "ready" && sources.revenue.data.failed > 0)
    notices.push(
      `${sources.revenue.data.failed} giao dịch thanh toán thất bại trong khoảng thời gian đã chọn.`,
    );
  if (
    sources.feedback.kind === "ready" &&
    sources.feedback.data.availability === "available" &&
    (sources.feedback.data.new_unresolved ?? 0) > 0
  )
    notices.push(`${sources.feedback.data.new_unresolved} góp ý mới cần được xem xét.`);

  if (ops && (ops.stuckSessions.value ?? 0) > 0)
    notices.push(`${ops.stuckSessions.value} phiên live bị kẹt, cần xử lý.`);
  if (ops && (ops.failedRuns.value ?? 0) > 0)
    notices.push(`${ops.failedRuns.value} lượt phát lỗi trong khoảng thời gian đã chọn.`);

  const allSourcesReady = primarySources.every((state) => state.kind === "ready");
  const allCardsMeasured = cards.every((card) => card.availability === "available");
  if (allSourcesReady && !allCardsMeasured && notices.length === 0)
    notices.push("Một số chỉ số chưa có đủ dữ liệu để kết luận.");
  if (allSourcesReady && allCardsMeasured && notices.length === 0)
    notices.push("Không có vấn đề nổi bật trong phạm vi dữ liệu hiện có.");

  return { title: "Tổng quan kinh doanh", attentionTitle: "Cần chú ý", cards, notices };
}
