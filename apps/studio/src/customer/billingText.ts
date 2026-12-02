import { formatCredit, formatCreditAmount } from "@livento/web-contract";
import { ApiError } from "../api/errors.ts";
import type { Wallet } from "../api/wallet.ts";
import { planLiveMinutes, planUnits } from "./planPricing.ts";
import type { PaymentOrder, ServicePlan } from "./types";
import { creditedText } from "./walletText.ts";

export function packValidityText(seconds: number | null | undefined): string {
  if (typeof seconds !== "number" || seconds <= 0 || !Number.isFinite(seconds))
    return "Hạn dùng theo thông tin gói thanh toán.";
  return `Có hạn ${new Intl.NumberFormat("vi-VN").format(seconds / 3600)} giờ kể từ lúc thanh toán thành công.`;
}

/** Present catalog validity without inferring a duration from a product category. */
export function billingPeriodText(
  plan: Pick<
    ServicePlan,
    "credit_validity_seconds" | "billing_period_count" | "billing_period_unit"
  >,
): string {
  const {
    credit_validity_seconds: seconds,
    billing_period_count: count,
    billing_period_unit: unit,
  } = plan;
  if (typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0) {
    return packValidityText(seconds);
  }
  if (!Number.isFinite(count) || count <= 0) return packValidityText(null);
  if (unit === "trial") return "Dùng thử theo thông tin gói thanh toán.";
  if (unit !== "day" && unit !== "month") return packValidityText(null);
  return `Chu kỳ ${new Intl.NumberFormat("vi-VN").format(count)} ${unit === "day" ? "ngày" : "tháng"}`;
}

// Everything a customer reads around paying: error texts and the result page states. Pure functions, so the wording is
// pinned by tests and the components only render it. Technical words (entitlement, lease, ms, provider status codes)
// never reach the customer.

/** Whole live minutes a plan or top-up delivers, or null when it carries none. */
export function creditMinutes(
  plan: Pick<ServicePlan, "live_minutes" | "live_credit_minutes">,
): number | null {
  const minutes = planLiveMinutes(plan);
  return minutes > 0 ? minutes : null;
}

export function creditLabel(minutes: number | null | undefined): string {
  return `${formatCreditAmount(minutes)} phút`;
}

/** A pending order is reused with its FROZEN price/minutes: true when it no longer matches what the page showed. */
export function checkoutOrderDiffers(
  order: Pick<
    PaymentOrder,
    "plan_code" | "amount_vnd" | "credit_grant_ms" | "photo_units" | "video_units"
  >,
  plan: Pick<
    ServicePlan,
    "code" | "amount_vnd" | "live_minutes" | "live_credit_minutes" | "photo_units" | "video_units"
  >,
): boolean {
  const { photo, video } = planUnits(plan);
  return (
    order.plan_code !== plan.code ||
    order.amount_vnd !== plan.amount_vnd ||
    order.credit_grant_ms !== (creditMinutes(plan) ?? 0) * 60_000 ||
    (order.photo_units ?? 0) !== photo ||
    (order.video_units ?? 0) !== video
  );
}

/** The three frozen numbers of an order as one line, for the "đơn cũ / hiện tại" warning. */
export function orderBenefitText(units: { live: number; photo: number; video: number }): string {
  const parts = [
    units.live > 0 ? `${formatCreditAmount(units.live)} phút` : "",
    units.photo > 0 ? `${units.photo} lượt ảnh` : "",
    units.video > 0 ? `${units.video} lượt video` : "",
  ].filter(Boolean);
  return parts.join(", ") || "không có số dư";
}

export function orderUnits(
  order: Pick<PaymentOrder, "credit_grant_ms" | "photo_units" | "video_units">,
) {
  return {
    live: order.credit_grant_ms / 60_000,
    photo: order.photo_units ?? 0,
    video: order.video_units ?? 0,
  };
}

/** The Vietnamese text for a failed checkout or payment lookup. Never the raw server message. */
export function checkoutErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409 && error.code === "PLAN_CHANGED")
      return "Gói đã thay đổi. Vui lòng tải lại trang để kiểm tra giá và quyền lợi rồi thử lại.";
    if (error.code === "PAYMENT_NOT_CONFIGURED" || (error.status === 503 && !error.code)) {
      return "Thanh toán trực tuyến đang tạm đóng. Bạn vui lòng liên hệ LIVENTO để được hỗ trợ.";
    }
    if (error.code === "PAYMENT_UNCONFIRMED") {
      return "Chưa xác nhận được khoản thanh toán. Bạn vui lòng thử lại sau ít phút.";
    }
    if (error.status === 403 || error.code === "FORBIDDEN") {
      return "Tài khoản của bạn chưa có quyền thanh toán cho không gian làm việc này.";
    }
    if (error.status === 401) {
      return "Phiên đăng nhập đã hết hạn. Bạn vui lòng đăng nhập lại.";
    }
    if (error.status === 429) {
      return "Bạn thao tác hơi nhanh. Vui lòng đợi một chút rồi thử lại.";
    }
    if (error.status >= 500) {
      return "Hệ thống đang bận. Bạn vui lòng thử lại sau ít phút.";
    }
    return "Chưa thể hoàn tất thanh toán. Bạn vui lòng thử lại hoặc liên hệ LIVENTO.";
  }
  if (error instanceof Error && error.name === "AbortError") {
    return "Hệ thống phản hồi chậm. Bạn chưa bị trừ tiền; hãy bấm thanh toán lại sau ít giây.";
  }
  if (error instanceof TypeError) {
    return "Không kết nối được tới hệ thống. Bạn vui lòng kiểm tra mạng và thử lại.";
  }
  return "Chưa thể hoàn tất thanh toán. Bạn vui lòng thử lại hoặc liên hệ LIVENTO.";
}

export type OrderTone = "wait" | "success" | "warn" | "error";

export interface OrderAction {
  label: string;
  href: string;
  primary?: boolean;
}

export interface OrderView {
  tone: OrderTone;
  title: string;
  body: string;
  /** Show the amount paid under the text. */
  showAmount: boolean;
  actions: OrderAction[];
  /** The page keeps asking the API while this is true. */
  poll: boolean;
}

export interface OrderViewContext {
  /** The customer came back from the provider through the cancel address (?status=cancel). */
  cancelled: boolean;
  /** Milliseconds since the page started waiting for this order. */
  waitedMs: number;
  /** Customer-facing name of the product when known, otherwise the code. */
  productName: string;
  workspaceName?: string;
  /** The plan that was bought, when the catalog could be read: what the order added is read from it. */
  plan?: ServicePlan | null;
  /** The balance after the purchase, when it could be read. */
  wallet?: Wallet | null;
}

export const pendingNoticeAfterMs = 60_000;
export const creditGrantWaitMs = 180_000;

const support: OrderAction = { label: "Liên hệ hỗ trợ", href: "/lien-he" };

/** What an order added, read from the order itself (frozen at checkout); the catalog is never consulted. A kind the order does not report stays unknown (null), never 0. */
function grantedOf(order: PaymentOrder) {
  return {
    live: order.credit_grant_ms / 60_000,
    photo: order.photo_units ?? null,
    video: order.video_units ?? null,
  };
}

/** What the result page says for one state of the order. `order` is null while the first answer is awaited. */
export function describeOrder(order: PaymentOrder | null, context: OrderViewContext): OrderView {
  const studio: OrderAction = {
    label: "Về Studio",
    href: order ? `/studio?workspace=${encodeURIComponent(order.tenant_id)}` : "/studio",
    primary: true,
  };
  const history: OrderAction = {
    label: "Lịch sử thanh toán",
    href: `${studio.href}&module=workspace#billing-history`,
  };

  if (!order) {
    return {
      tone: "wait",
      title: "Đang xác nhận thanh toán",
      body: "Hệ thống đang chờ xác nhận từ cổng thanh toán. Vui lòng không đóng trang này.",
      showAmount: false,
      actions: [],
      poll: true,
    };
  }

  switch (order.status) {
    case "pending":
      if (context.cancelled) {
        // The return address is only a hint: a delayed provider confirmation or an edited link must not stop the
        // check. Only the order's own status ends it, so offer history and support after a wait.
        const waited = context.waitedMs >= pendingNoticeAfterMs;
        return {
          tone: "wait",
          title: "Bạn đã quay lại từ trang thanh toán",
          body: "LIVENTO chưa nhận được xác nhận. Nếu đã chuyển tiền, đừng chuyển lại. Bạn có thể kiểm tra trạng thái trong lịch sử thanh toán.",
          showAmount: false,
          actions: waited ? [history, support] : [],
          poll: true,
        };
      }
      if (context.waitedMs >= pendingNoticeAfterMs) {
        return {
          tone: "wait",
          title: "Chưa nhận được xác nhận",
          body: "Nếu bạn đã chuyển tiền, số dư sẽ được cộng trong ít phút. Bạn có thể rời trang này, chúng tôi sẽ cộng ngay khi nhận được xác nhận.",
          showAmount: false,
          actions: [support],
          poll: true,
        };
      }
      return {
        tone: "wait",
        title: "Đang xác nhận thanh toán",
        body: "Vui lòng không đóng trang này. LIVENTO đang kiểm tra kết quả thanh toán của bạn.",
        showAmount: false,
        actions: [],
        poll: true,
      };
    case "paid":
      if (order.credit_grant_status === "pending") {
        if (context.waitedMs >= creditGrantWaitMs)
          return {
            tone: "warn",
            title: "Đã nhận thanh toán, đang đối soát chậm",
            body: "Việc cộng số dư đang lâu hơn dự kiến. Bạn không cần thanh toán lại. Hãy kiểm tra lại hoặc gửi mã đơn cho LIVENTO để được hỗ trợ.",
            showAmount: true,
            actions: [history, support],
            poll: false,
          };
        return {
          tone: "success",
          title: "Đã nhận thanh toán · Đang cộng số dư",
          body: "Chúng tôi đang cộng số dư vào không gian làm việc của bạn. Bạn không cần thanh toán lại.",
          showAmount: true,
          actions: [],
          poll: true,
        };
      }
      if (order.credit_grant_status === "failed") {
        return {
          tone: "warn",
          title: "Đã nhận thanh toán, số dư chưa được cộng",
          body: "Đội ngũ LIVENTO sẽ xử lý giúp bạn, bạn không cần thanh toán lại.",
          showAmount: true,
          actions: [history, support, studio],
          poll: false,
        };
      }
      if (order.credit_grant_status === "none") {
        // The order granted nothing by itself: never say "added".
        return {
          tone: "success",
          title: "Đã nhận thanh toán",
          body: `${context.productName} đã được ghi nhận. Đơn này không có lần cộng số dư riêng; xem số dư hiện tại trong Studio.`,
          showAmount: true,
          actions: [studio],
          poll: false,
        };
      }
      return {
        tone: "success",
        title: `Đã cộng số dư vào ${context.workspaceName || "không gian làm việc của bạn"}`,
        body: `${creditedText(grantedOf(order), context.wallet ?? null)} ${
          order.credit_validity_seconds
            ? `${packValidityText(order.credit_validity_seconds)} Phần hết hạn không được hoàn tiền.`
            : "Xem hạn dùng trong mục Số dư."
        }`,
        showAmount: true,
        actions: [studio],
        poll: false,
      };
    case "failed":
      return {
        tone: "error",
        title: "Thanh toán chưa thành công",
        body: "LIVENTO chưa xác minh được khoản thanh toán. Nếu đã chuyển tiền, đừng chuyển lại và hãy liên hệ hỗ trợ.",
        showAmount: false,
        actions: [history, support],
        poll: false,
      };
    case "expired":
      return {
        tone: "warn",
        title: "Đơn thanh toán đã hết hạn",
        body: "Đơn này đã hết hạn. Nếu đã chuyển tiền, đừng chuyển lại và hãy liên hệ hỗ trợ để kiểm tra.",
        showAmount: false,
        actions: [history, support],
        poll: false,
      };
    case "cancelled":
      return {
        tone: "warn",
        title: "Đơn thanh toán đã bị hủy",
        body: "Đơn này đã bị hủy. Nếu đã chuyển tiền, đừng chuyển lại và hãy liên hệ hỗ trợ để kiểm tra.",
        showAmount: false,
        actions: [history, support],
        poll: false,
      };
    default:
      return {
        tone: "error",
        title: "Chưa thể xác minh thanh toán",
        body: "Bạn vui lòng liên hệ LIVENTO để được kiểm tra đơn này.",
        showAmount: false,
        actions: [support],
        poll: false,
      };
  }
}

/** Payment and minute delivery are separate outcomes in payment history (photo and video units are not on the order). */
export function creditGrantText(
  order: Pick<PaymentOrder, "status" | "credit_grant_status" | "credit_grant_ms">,
): string {
  if (order.status !== "paid") return "Chưa cộng số dư: thanh toán chưa hoàn tất.";
  const amount = `${formatCredit(order.credit_grant_ms)} phút`;
  switch (order.credit_grant_status) {
    case "granted":
      return `Đã cộng ${amount}.`;
    case "pending":
      return `Đang chờ cộng ${amount}. Không thanh toán lại; kiểm tra lại hoặc liên hệ hỗ trợ kèm mã giao dịch.`;
    case "failed":
      return `Chưa cộng được ${amount}. Không thanh toán lại; liên hệ hỗ trợ kèm mã giao dịch để đối soát.`;
    default:
      return "Gói này không có lần cộng phút live riêng.";
  }
}

/** The text for a lookup that failed (network, expired sign-in, unknown order). */
export function orderLookupErrorView(error: unknown, retryHref: string): OrderView {
  const notFound = error instanceof ApiError && error.status === 404;
  return {
    tone: "error",
    title: "Chưa thể xác minh",
    body: notFound
      ? "Không tìm thấy đơn thanh toán này trong tài khoản của bạn. Nếu bạn đã thanh toán, hãy liên hệ LIVENTO."
      : checkoutErrorText(error),
    showAmount: false,
    actions: [{ label: "Thử lại", href: retryHref, primary: true }, support],
    poll: false,
  };
}

/** Order rows carry only `plan_code` (older code read a `plan` field that the API never sent, showing "undefined"). */
export function orderPlanLabel(
  order: { plan_code?: string; plan?: string },
  plans: ReadonlyArray<Pick<ServicePlan, "code" | "name">>,
): string {
  const code = order.plan_code || order.plan || "";
  return plans.find((plan) => plan.code === code)?.name || code || "Gói dịch vụ";
}

export function formatBillingTime(value: string | number): string {
  return new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

export function billingOrderResultHref(orderID: string): string {
  return "/thanh-toan/ket-qua?livento_order_id=" + encodeURIComponent(orderID);
}
