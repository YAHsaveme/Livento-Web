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
  "paid_revenue" | "transactions" | "total_users" | "new_users" | "feedback_count";

export interface OverviewCardModel {
  id: OverviewCardID;
  label: string;
  value: number | null;
  availability: AdminUIAvailability;
  helper: string;
  format?: "vnd";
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

function count(value: number | null): Pick<OverviewCardModel, "availability" | "value"> {
  return { availability: value === null ? "unknown" : "available", value };
}

function sourceNotice<T>(state: AdminQueryState<T>, label: string): string | null {
  if (state.kind === "forbidden") return `Không có quyền xem ${label}.`;
  if (state.kind === "unavailable") return `Tạm thời chưa thể xác minh ${label}.`;
  if (state.kind === "disabled")
    return `${label.charAt(0).toUpperCase()}${label.slice(1)} chưa được bật.`;
  return null;
}

export function buildOverviewModel(sources: OverviewSources): OverviewModel {
  const revenue = fromQuery(sources.revenue, (data) => measured(data.paid_revenue_vnd));
  const transactions = fromQuery(sources.revenue, (data) => count(data.transactions));
  const totalUsers = fromQuery(sources.overview, (data) => count(data.registered_users));
  const newUsers = fromQuery(sources.overview, (data) => count(data.new_users));
  const feedbackCount = fromQuery(sources.feedback, (data) => ({
    availability: data.availability === "available" ? "available" : "unknown",
    value: data.availability === "available" ? data.submissions : null,
  }));

  const cards: OverviewCardModel[] = [
    {
      id: "paid_revenue",
      label: "Doanh thu đã thanh toán",
      ...revenue,
      format: "vnd",
      helper:
        "Chỉ tính giao dịch LIVENTO đã được xác nhận thanh toán trong khoảng thời gian đã chọn.",
    },
    {
      id: "transactions",
      label: "Tổng giao dịch",
      ...transactions,
      helper: "Tổng số giao dịch ở mọi trạng thái trong khoảng thời gian đã chọn.",
    },
    {
      id: "total_users",
      label: "Tổng người dùng",
      ...totalUsers,
      helper: "Tổng số tài khoản người dùng đã đăng ký trên LIVENTO.",
    },
    {
      id: "new_users",
      label: "Người dùng mới",
      ...newUsers,
      helper: "Tài khoản đăng ký mới trong khoảng thời gian đã chọn.",
    },
    {
      id: "feedback_count",
      label: "Phản hồi người dùng",
      ...feedbackCount,
      helper: "Tổng số phản hồi được ghi nhận; không hiển thị nội dung cá nhân trên Overview.",
    },
  ];

  const primarySources = [sources.revenue, sources.overview, sources.feedback];
  const notices: string[] = [];
  if (primarySources.some((state) => state.kind === "idle" || state.kind === "loading"))
    notices.push("Đang cập nhật một số chỉ số cốt lõi. Kết luận có thể thay đổi sau khi tải xong.");

  for (const notice of [
    sourceNotice(sources.revenue, "doanh thu và giao dịch"),
    sourceNotice(sources.overview, "số liệu người dùng"),
    sourceNotice(sources.feedback, "phản hồi người dùng"),
  ])
    if (notice) notices.push(notice);

  if (
    sources.revenue.kind === "ready" &&
    sources.revenue.data.failed !== null &&
    sources.revenue.data.failed > 0
  )
    notices.push(
      `${sources.revenue.data.failed} giao dịch thanh toán thất bại trong khoảng thời gian đã chọn.`,
    );
  if (
    sources.feedback.kind === "ready" &&
    sources.feedback.data.availability === "available" &&
    (sources.feedback.data.new_unresolved ?? 0) > 0
  )
    notices.push(`${sources.feedback.data.new_unresolved} phản hồi mới cần được xem xét.`);

  const allSourcesReady = primarySources.every((state) => state.kind === "ready");
  const allCardsMeasured = cards.every((card) => card.availability === "available");
  if (allSourcesReady && !allCardsMeasured && notices.length === 0)
    notices.push("Một số chỉ số cốt lõi chưa có đủ dữ liệu để kết luận.");
  if (allSourcesReady && allCardsMeasured && notices.length === 0)
    notices.push("Không có vấn đề nổi bật trong các chỉ số cốt lõi hiện có.");

  return { title: "Tổng quan kinh doanh", attentionTitle: "Cần chú ý", cards, notices };
}
