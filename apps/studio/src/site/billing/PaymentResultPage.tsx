import { CheckCircle2, CircleAlert, Clock3, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../api";
import { ApiError } from "../../api/errors";
import { subscribeAccessToken } from "../../api/transport";
import {
  describeOrder,
  formatBillingTime,
  orderLookupErrorView,
  type OrderView,
} from "../../customer/billingText";
import { customerApi } from "../../customer/api";
import { formatVND } from "../../customer/format";
import type { PaymentOrder, ServicePlan } from "../../customer/types";
import { SiteFrame } from "../components/SiteFrame";
import { useDocumentTitle } from "../useDocumentTitle";
import { forgetCheckoutOrder } from "../../customer/checkoutAttempt";
import { isUUID, paymentOrderKey, paymentTenantKey } from "./storage";

const pollEveryMs = 3000;
const maxPolls = 60; // Automatic checks are bounded; manual retry remains available.

const icons = {
  wait: Clock3,
  success: CheckCircle2,
  warn: CircleAlert,
  error: CircleAlert,
} as const;

/** Find the order in the customer's own workspaces when this browser did not remember which one paid (another browser or device). */
async function findOrder(orderID: string, remembered: string): Promise<PaymentOrder> {
  const tried = new Set<string>();
  const attempt = async (tenantID: string) => {
    tried.add(tenantID);
    return customerApi.getPaymentOrder(tenantID, orderID);
  };
  if (isUUID(remembered)) {
    try {
      return await attempt(remembered);
    } catch (error) {
      if (!(error instanceof ApiError) || ![403, 404].includes(error.status)) throw error;
    }
  }
  for (const workspace of await api.listWorkspaces()) {
    if (tried.has(workspace.id)) continue;
    try {
      return await attempt(workspace.id);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
    }
  }
  throw new ApiError("order not found", "NOT_FOUND", 404);
}

export function PaymentResultPage() {
  useDocumentTitle("Kết quả thanh toán LIVENTO");
  const params = new URLSearchParams(window.location.search);
  const queryOrderID = params.get("livento_order_id") || "";
  const cancelled = params.get("status") === "cancel";
  const orderID = isUUID(queryOrderID)
    ? queryOrderID
    : window.sessionStorage.getItem(paymentOrderKey) || "";
  const rememberedTenant = window.sessionStorage.getItem(paymentTenantKey) || "";
  const [verifiedView, setView] = useState<OrderView>(() =>
    describeOrder(null, {
      cancelled,
      waitedMs: 0,
      productName: "",
    }),
  );
  const [attempt, setAttempt] = useState(0);
  const [amount, setAmount] = useState<number | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [snapshot, setSnapshot] = useState<{
    orderID: string;
    userID: typeof api.userID;
    title: string;
    checkedAt: number;
  } | null>(null);

  useEffect(() => {
    const syncConnectivity = () => {
      if (navigator.onLine) {
        setView(describeOrder(null, { cancelled, waitedMs: 0, productName: "" }));
        setAmount(null);
      }
      setOnline(navigator.onLine);
    };
    window.addEventListener("online", syncConnectivity);
    window.addEventListener("offline", syncConnectivity);
    return () => {
      window.removeEventListener("online", syncConnectivity);
      window.removeEventListener("offline", syncConnectivity);
    };
  }, [cancelled]);

  useEffect(() => {
    if (!online) return;
    let active = true;
    let timer = 0;
    let polls = 0;
    let currentUserID = api.userID;
    const unsubscribe = subscribeAccessToken(() => {
      const nextUserID = api.userID;
      if (nextUserID === currentUserID) return;
      const hadUser = Boolean(currentUserID);
      currentUserID = nextUserID;
      if (!hadUser) return;
      active = false;
      window.clearTimeout(timer);
      setSnapshot(null);
      setView(describeOrder(null, { cancelled, waitedMs: 0, productName: "" }));
      setAmount(null);
      setAttempt((value) => value + 1);
    });
    const startedAt = Date.now();
    const loginHref = `/dang-nhap?returnTo=${encodeURIComponent(
      window.location.pathname + window.location.search,
    )}`;
    async function load() {
      if (!isUUID(orderID)) {
        setView({
          tone: "error",
          title: "Chưa thể xác minh",
          body: "Không tìm thấy mã đơn thanh toán. Nếu bạn đã thanh toán, hãy liên hệ LIVENTO để được kiểm tra.",
          showAmount: false,
          actions: [{ label: "Liên hệ hỗ trợ", href: "/lien-he", primary: true }],
          poll: false,
        });
        return;
      }
      try {
        if (!api.token && !(await api.refreshSession())) {
          // Paying in a bank app often returns the customer to a browser that is signed out.
          if (active && navigator.onLine) window.location.assign(loginHref);
          return;
        }
        if (!active) return;
        const userID = api.userID;
        const order = await findOrder(orderID, rememberedTenant);
        const checkedAt = Date.now();
        if (!active || userID !== api.userID) return;
        try {
          window.sessionStorage.setItem(paymentTenantKey, order.tenant_id);
        } catch {
          // Optional hint for future lookups.
        }
        // Only the API's own final state frees the key; "?status=cancel" alone may leave the order pending and reusable.
        if (["paid", "failed", "expired"].includes(order.status))
          forgetCheckoutOrder(window.sessionStorage, order.id);
        const plan = await productPlan(order.plan_code);
        if (!active || userID !== api.userID) return;
        const name = plan?.name || order.plan_code;
        // After a paid order the balance is read once so the page can say what is left in total.
        const wallet =
          order.status === "paid" && order.credit_grant_status !== "pending"
            ? await api.getWallet(order.tenant_id).catch(() => null)
            : null;
        if (!active || userID !== api.userID) return;
        const next = describeOrder(order, {
          cancelled,
          waitedMs:
            polls >= maxPolls ? Math.max(180_000, Date.now() - startedAt) : Date.now() - startedAt,
          productName: name,
          plan,
          wallet: wallet?.kind === "ready" ? wallet.wallet : null,
          workspaceName: (await api.listWorkspaces().catch(() => [])).find(
            (workspace) => workspace.id === order.tenant_id,
          )?.name,
        });
        if (!active || !navigator.onLine || userID !== api.userID) return;
        if (polls >= maxPolls && next.poll) {
          next.poll = false;
          next.actions = [
            {
              label: "Lịch sử thanh toán",
              href:
                "/studio?workspace=" +
                encodeURIComponent(order.tenant_id) +
                "&module=workspace#billing-history",
            },
            { label: "Liên hệ hỗ trợ", href: "/lien-he" },
          ];
        }
        if (order.status === "paid" && order.credit_grant_status !== "pending") {
          try {
            window.localStorage.setItem("livento.credit.updated", String(Date.now()));
          } catch {
            /* Storage may be blocked; Studio also refreshes on focus. */
          }
        }
        setSnapshot({ orderID, userID, title: next.title, checkedAt });
        setView(next);
        setAmount(order.amount_vnd);
        if (next.poll && polls++ < maxPolls) timer = window.setTimeout(load, pollEveryMs);
      } catch (loadError) {
        if (active && navigator.onLine) {
          if (loadError instanceof ApiError && [401, 403, 404].includes(loadError.status)) {
            setSnapshot(null);
          }
          setView(
            orderLookupErrorView(loadError, window.location.pathname + window.location.search),
          );
          setAmount(null);
        }
      }
    }
    void load();
    return () => {
      active = false;
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [orderID, rememberedTenant, cancelled, attempt, online]);

  const lastCheck =
    snapshot?.orderID === orderID && snapshot.userID && snapshot.userID === api.userID
      ? snapshot
      : null;
  const view: OrderView = online
    ? verifiedView
    : {
        tone: "warn",
        title: "Đang ngoại tuyến",
        body: "Chưa thể kiểm tra thanh toán. Nếu đã chuyển tiền, đừng chuyển lại.",
        showAmount: false,
        actions: [],
        poll: false,
      };
  const Icon = icons[view.tone];
  return (
    <SiteFrame>
      <section className="payment-result">
        <div className="payment-result-panel" aria-live="polite">
          {view.tone === "wait" && view.poll && view.actions.length === 0 ? (
            <LoaderCircle className="spin" size={34} />
          ) : (
            <Icon
              className={
                view.tone === "success"
                  ? "payment-success-icon"
                  : view.tone === "wait"
                    ? "payment-pending-icon"
                    : "payment-error-icon"
              }
              size={38}
            />
          )}
          <h1>{view.title}</h1>
          <p>{view.body}</p>
          {!online && lastCheck && (
            <p>
              Lần kiểm tra gần nhất: {lastCheck.title} ·{" "}
              <time dateTime={new Date(lastCheck.checkedAt).toISOString()}>
                {formatBillingTime(lastCheck.checkedAt)}
              </time>
            </p>
          )}
          {isUUID(orderID) && (
            <p>
              Mã đơn: <code style={{ overflowWrap: "anywhere" }}>{orderID}</code>
            </p>
          )}
          {online && !view.poll && isUUID(orderID) && (
            <button
              type="button"
              className="site-button site-button-outline"
              onClick={() => setAttempt((value) => value + 1)}
            >
              Kiểm tra lại
            </button>
          )}
          {view.showAmount && amount !== null && (
            <strong className="payment-amount">{formatVND(amount)}</strong>
          )}
          {view.actions.map((action) => (
            <a
              key={action.label}
              className={`site-button ${action.primary ? "site-button-primary" : "site-button-outline"}`}
              href={action.href}
            >
              {action.label}
            </a>
          ))}
        </div>
      </section>
    </SiteFrame>
  );
}

let planCache: Map<string, ServicePlan> | null = null;

/** The plan or top-up pack that was bought (its name and its three numbers); null when the lists cannot be read. */
async function productPlan(code: string): Promise<ServicePlan | null> {
  if (!planCache) {
    planCache = new Map();
    try {
      const [plans, topups] = await Promise.all([
        customerApi.listPlans(),
        customerApi.listTopups().catch(() => [] as ServicePlan[]),
      ]);
      for (const item of [...plans, ...topups]) planCache.set(item.code, item);
    } catch {
      planCache = null;
      return null;
    }
  }
  return planCache.get(code) ?? null;
}
