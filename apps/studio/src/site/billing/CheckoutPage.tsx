import { creditConversionText, formatCredit, formatCreditAmount } from "@livento/web-contract";
import { ArrowRight, Building2, Check, LoaderCircle, ShieldCheck } from "lucide-react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../api";
import { customerApi } from "../../customer/api";
import {
  checkoutErrorText,
  checkoutOrderDiffers,
  creditMinutes,
  creditBenefitText,
  creditLabel,
  packValidityText,
} from "../../customer/billingText";
import { CHECKOUT_PROVIDER, isTrustedCheckoutURL } from "../../customer/checkoutProvider";
import { formatVND } from "../../customer/format";
import {
  workspaceCreateAttempt,
  type WorkspaceCreateAttempt,
} from "../../customer/workspaceCreateAttempt";
import type { CheckoutSession, PaymentOrder, ServicePlan } from "../../customer/types";
import type { Workspace } from "../../types";
import { SiteFrame } from "../components/SiteFrame";
import { useDocumentTitle } from "../useDocumentTitle";
import { paymentOrderKey, paymentTenantKey } from "./storage";

function periodLabel(plan: ServicePlan) {
  if (plan.credit_validity_seconds) return packValidityText(plan.credit_validity_seconds);
  if (plan.billing_period_unit === "day") return "Hiệu lực trọn 24 giờ";
  if (plan.billing_period_count === 1) return "Chu kỳ 01 tháng";
  if (plan.billing_period_count === 3) return "Chu kỳ 03 tháng";
  if (plan.billing_period_count === 12) return "Chu kỳ 12 tháng";
  return `Chu kỳ ${plan.billing_period_count} tháng`;
}

export function CheckoutPage() {
  useDocumentTitle("Thanh toán gói LIVENTO");
  const planCode = new URLSearchParams(window.location.search).get("plan") || "";
  const requestedWorkspace = new URLSearchParams(window.location.search).get("workspace") || "";
  const [plan, setPlan] = useState<ServicePlan | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [tenantID, setTenantID] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState<{
    session: CheckoutSession;
    order: PaymentOrder;
    tenant: string;
    planCode: string;
  } | null>(null);
  // Initial load failures (plans/session/workspaces) block the page: never show the create form
  // for a user whose workspace list could not be read.
  const [loadError, setLoadError] = useState("");
  const createLock = useRef(false);
  const createAttempt = useRef<WorkspaceCreateAttempt | null>(null);

  const loginURL = useMemo(
    () =>
      `/dang-nhap?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`,
    [],
  );

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setLoading(true);
    setError("");
    setLoadError("");
    let active = true;
    async function load() {
      try {
        // A top-up pack ("nạp thêm credit") is bought through the same page as a plan.
        const [plans, topups] = await Promise.all([
          customerApi.listPlans(),
          customerApi.listTopups().catch(() => [] as ServicePlan[]),
        ]);
        if (!active) return;
        setPlan(
          [...plans, ...topups].find((item) => item.code === planCode && item.checkout_enabled) ||
            null,
        );
        const hasSession = Boolean(api.token) || (await api.refreshSession());
        if (!active) return;
        setAuthenticated(hasSession);
        if (!hasSession) return;
        const items = await api.listWorkspaces();
        if (!active) return;
        setWorkspaces(items);
        const preferred =
          requestedWorkspace || window.sessionStorage.getItem("livento.studio.workspace") || "";
        const selected = items.find((item) => item.id === preferred);
        setTenantID(selected?.id || (requestedWorkspace ? "" : items[0]?.id || ""));
        if (requestedWorkspace && !selected)
          setError(
            "Bạn không còn quyền truy cập doanh nghiệp đã chọn. Vui lòng chọn lại doanh nghiệp trước khi thanh toán.",
          );
      } catch (loadError) {
        if (active) setLoadError(checkoutErrorText(loadError));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [planCode, requestedWorkspace, attempt]);

  async function createWorkspace(event: FormEvent) {
    event.preventDefault();
    if (workspaceName.trim().length < 2 || createLock.current) return;
    createLock.current = true;
    setSubmitting(true);
    setError("");
    try {
      createAttempt.current = workspaceCreateAttempt(createAttempt.current, workspaceName);
      const { name, slug, idempotencyKey } = createAttempt.current;
      const workspace = await api.createWorkspace(name, slug, idempotencyKey);
      setWorkspaces([workspace]);
      setTenantID(workspace.id);
    } catch (createError) {
      setError(checkoutErrorText(createError));
    } finally {
      createLock.current = false;
      setSubmitting(false);
    }
  }

  function go(session: CheckoutSession, tenant: string) {
    if (!isTrustedCheckoutURL(session.checkout_url, CHECKOUT_PROVIDER)) {
      throw new Error("Địa chỉ thanh toán không thuộc cổng thanh toán được tin cậy.");
    }
    window.sessionStorage.setItem(paymentOrderKey, session.order_id);
    window.sessionStorage.setItem(paymentTenantKey, tenant);
    window.location.assign(session.checkout_url);
  }

  // The warning belongs to one workspace and plan; changing either discards it.
  useEffect(() => {
    setStale((current) =>
      current && (current.tenant !== tenantID || current.planCode !== planCode) ? null : current,
    );
  }, [tenantID, planCode]);

  // The first click after opening this page is a new purchase intention (new key); only retries
  // inside the same page-open and workspace/plan reuse the key.
  const intent = useRef("");
  async function checkout(forceFresh = false) {
    if (!plan || !tenantID) return;
    const identity = `${tenantID}:${plan.code}`;
    const fresh = forceFresh || intent.current !== identity;
    intent.current = identity;
    setSubmitting(true);
    setError("");
    setStale(null);
    try {
      const session = await customerApi.createCheckout(
        tenantID,
        plan.code,
        CHECKOUT_PROVIDER,
        fresh,
      );
      // A pending order is reused with the price and minutes frozen when it was made.
      const order = await customerApi.getPaymentOrder(tenantID, session.order_id);
      if (checkoutOrderDiffers(order, plan)) {
        setStale({ session, order, tenant: tenantID, planCode: plan.code });
        setSubmitting(false);
        return;
      }
      go(session, tenantID);
    } catch (checkoutError) {
      setError(checkoutErrorText(checkoutError));
      setSubmitting(false);
    }
  }

  return (
    <SiteFrame>
      <section className="billing-page">
        <div className="site-container billing-shell">
          <header>
            <span className="site-eyebrow">Thanh toán bảo mật</span>
            <h1>
              {plan?.product_kind === "topup" ? "Xác nhận nạp thêm credit" : "Xác nhận gói LIVENTO"}
            </h1>
            <p>
              {plan?.product_kind === "topup"
                ? "Credit được cộng sau khi thanh toán được xác nhận. Gói đang dùng không thay đổi."
                : "Gói dịch vụ chỉ được kích hoạt sau khi thanh toán được xác nhận. Quyền lợi đã mua được giữ nguyên trong suốt chu kỳ."}
            </p>
          </header>
          {loading && (
            <div className="billing-state">
              <LoaderCircle className="spin" size={24} /> Đang tải dữ liệu từ hệ thống
            </div>
          )}
          {!loading && loadError && (
            <div className="billing-state" role="alert">
              <p>{loadError}</p>
              <button
                type="button"
                className="site-button site-button-primary"
                onClick={() => setAttempt((value) => value + 1)}
              >
                Thử tải lại thanh toán
              </button>
            </div>
          )}
          {!loading && !loadError && !plan && (
            <div className="billing-state">
              <strong>Gói dịch vụ chưa sẵn sàng để thanh toán.</strong>
              <p>Vui lòng quay lại bảng giá hoặc liên hệ đội ngũ LIVENTO.</p>
              <a className="site-button site-button-primary" href="/#bang-gia">
                Quay lại bảng giá
              </a>
              <a className="site-button site-button-outline" href="/lien-he">
                Liên hệ tư vấn
              </a>
            </div>
          )}
          {!loading && !loadError && plan && authenticated === false && (
            <div className="billing-state">
              <strong>Đăng nhập để tiếp tục</strong>
              <p>Vui lòng đăng nhập để thanh toán cho doanh nghiệp của bạn.</p>
              <a className="site-button site-button-primary" href={loginURL}>
                Đăng nhập <ArrowRight size={17} />
              </a>
              <p>
                Chưa có tài khoản? <a href="/dang-ky">Đăng ký</a>
              </p>
            </div>
          )}
          {!loading && !loadError && plan && authenticated && (
            <div className="billing-grid">
              <article className="billing-plan">
                <span>Gói đã chọn</span>
                <h2>{plan.name}</h2>
                {plan.original_amount_vnd > plan.amount_vnd && (
                  <del>{formatVND(plan.original_amount_vnd)}</del>
                )}
                <strong>{formatVND(plan.amount_vnd)}</strong>
                <p>
                  {plan.product_kind === "topup"
                    ? "Chỉ cộng credit, không thay đổi gói đang dùng."
                    : plan.billing_period_unit === "day"
                      ? Number.isFinite(plan.live_credit_minutes)
                        ? `Live thử với ${formatCreditAmount(plan.live_credit_minutes)} credit`
                        : "Live thử"
                      : creditBenefitText(plan.description, plan)}
                </p>
                {creditMinutes(plan) !== null && (
                  <small>
                    <strong>Credit được cộng: {creditLabel(creditMinutes(plan) as number)}</strong>
                    <br />
                    {creditConversionText}
                    {plan.credit_validity_seconds && (
                      <span>
                        {packValidityText(plan.credit_validity_seconds)} Phút hết hạn không được
                        hoàn tiền.
                      </span>
                    )}
                  </small>
                )}
                {plan.product_kind !== "topup" && <small>{periodLabel(plan)}</small>}
                <em>{creditBenefitText(plan.value_note, plan)}</em>
                <ul>
                  {plan.features.slice(0, 6).map((feature) => (
                    <li key={feature}>
                      <Check size={15} aria-hidden="true" />
                      <span>{creditBenefitText(feature, plan)}</span>
                    </li>
                  ))}
                </ul>
              </article>
              <section className="billing-action">
                <div>
                  <ShieldCheck size={22} />
                  <span>
                    <strong>Thanh toán được bảo vệ</strong>
                    <small>LIVENTO không lưu thông tin ví hoặc thẻ của bạn.</small>
                  </span>
                </div>
                {workspaces.length > 0 ? (
                  <label>
                    <span>Doanh nghiệp thanh toán</span>
                    <select value={tenantID} onChange={(event) => setTenantID(event.target.value)}>
                      {!tenantID && <option value="">Chọn doanh nghiệp</option>}
                      {workspaces.map((workspace) => (
                        <option key={workspace.id} value={workspace.id}>
                          {workspace.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <form onSubmit={createWorkspace}>
                    <label>
                      <span>Tên doanh nghiệp</span>
                      <input
                        value={workspaceName}
                        onChange={(event) => setWorkspaceName(event.target.value)}
                        maxLength={120}
                        placeholder="Tên doanh nghiệp của bạn"
                      />
                    </label>
                    <button
                      className="site-button site-button-outline"
                      type="submit"
                      disabled={submitting}
                    >
                      <Building2 size={17} /> Tạo doanh nghiệp và tiếp tục
                    </button>
                  </form>
                )}
                {tenantID && (
                  <p role="status">
                    Cộng vào:{" "}
                    <strong>
                      {workspaces.find((workspace) => workspace.id === tenantID)?.name}
                    </strong>
                    .
                  </p>
                )}
                {stale && (
                  <div className="billing-error" role="alert">
                    <p>
                      Đơn đã tạo:{" "}
                      <strong>
                        {formatCredit(stale.order.credit_grant_ms)} credit ·{" "}
                        {formatVND(stale.order.amount_vnd)}
                      </strong>
                      . Hiện tại: {creditLabel(creditMinutes(plan) ?? 0)} ·{" "}
                      {formatVND(plan.amount_vnd)}. Chọn đơn để tiếp tục.
                    </p>
                    <button
                      className="site-button site-button-outline"
                      type="button"
                      onClick={() => {
                        try {
                          if (stale.tenant !== tenantID || stale.planCode !== plan.code) {
                            setStale(null);
                            return;
                          }
                          go(stale.session, stale.tenant);
                        } catch (e) {
                          setError(checkoutErrorText(e));
                        }
                      }}
                    >
                      Thanh toán theo đơn cũ
                    </button>{" "}
                    <button
                      className="site-button site-button-primary"
                      type="button"
                      onClick={() => void checkout(true)}
                    >
                      Tạo đơn mới theo giá hiện tại
                    </button>
                  </div>
                )}
                {error && (
                  <div className="billing-error" role="alert">
                    {error}
                  </div>
                )}
                <button
                  className="site-button site-button-primary site-button-large"
                  type="button"
                  onClick={() => void checkout()}
                  disabled={submitting || !tenantID}
                >
                  {submitting ? (
                    <>
                      <LoaderCircle className="spin" size={18} /> Đang xử lý
                    </>
                  ) : (
                    <>
                      Thanh toán {formatVND(plan.amount_vnd)} qua PayOS <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </section>
            </div>
          )}
        </div>
      </section>
    </SiteFrame>
  );
}
