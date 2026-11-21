import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PlatformReadError } from "../client";
import {
  contactRevealPurposes,
  type AdminCustomerDetailV2,
  type ContactRevealInput,
  type ContactRevealResult,
} from "../contracts";
import type { TenantWallets } from "../walletContracts";
import { WalletBalances } from "./WalletBalances";

export interface CustomerDetailApi {
  read: (id: string, signal: AbortSignal) => Promise<AdminCustomerDetailV2>;
  reveal: (
    id: string,
    input: ContactRevealInput,
    signal: AbortSignal,
  ) => Promise<ContactRevealResult>;
  wallets: (tenant: string, signal: AbortSignal) => Promise<TenantWallets>;
}
type Remote<T> =
  { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: T };
// At most this many workspaces are read automatically; wallet reads are per workspace.
const creditReadLimit = 10;

const datetime = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const number = (value: number) => new Intl.NumberFormat("vi-VN").format(value);
const roleLabels: Record<string, string> = {
  owner: "Chủ doanh nghiệp",
  admin: "Quản trị",
  member: "Thành viên",
  viewer: "Chỉ xem",
};
const statusLabels: Record<string, string> = {
  active: "Đang dùng",
  trialing: "Dùng thử",
  past_due: "Quá hạn",
  cancelled: "Đã hủy",
  canceled: "Đã hủy",
  expired: "Hết hạn",
};
const consentLabels: Record<string, string> = {
  opted_in: "Đã đồng ý",
  opted_out: "Đã từ chối",
  unknown: "Chưa rõ",
};
const purposeLabels: Record<(typeof contactRevealPurposes)[number], string> = {
  customer_support: "Hỗ trợ khách hàng",
  account_security: "Bảo mật tài khoản",
  billing_support: "Hỗ trợ thanh toán",
  compliance: "Tuân thủ",
};
const fieldLabels = { email: "Email", phone: "Số điện thoại" } as const;

export function customerDetailError(error: unknown, action: "read" | "reveal"): string {
  const status = error instanceof PlatformReadError ? error.status : 0;
  if (status === 403)
    return action === "reveal"
      ? "Bạn chưa có quyền xem liên hệ."
      : "Bạn chưa có quyền xem chi tiết khách hàng.";
  if (status === 404) return "Không tìm thấy khách hàng này.";
  if (status === 429) return "Thao tác quá nhanh. Vui lòng thử lại sau ít phút.";
  return action === "reveal"
    ? "Chưa thể xem liên hệ lúc này. Vui lòng thử lại sau."
    : "Chưa thể tải chi tiết khách hàng. Vui lòng thử lại sau.";
}

// Owns the only copy of a revealed value. It is cleared on hide, unmount and customer change.
function ContactReveal({
  customerId,
  field,
  masked,
  reveal,
}: {
  customerId: string;
  field: ContactRevealInput["field"];
  masked: string | null;
  reveal: CustomerDetailApi["reveal"];
}) {
  const [purpose, setPurpose] = useState("");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const purposeControl = useRef<HTMLSelectElement>(null);
  const hideControl = useRef<HTMLButtonElement>(null);
  const focusAfterChange = useRef(false);
  useLayoutEffect(() => {
    if (!focusAfterChange.current || busy) return;
    focusAfterChange.current = false;
    if (value) hideControl.current?.focus();
    else purposeControl.current?.focus();
  }, [value, busy]);
  useEffect(() => {
    return () => {
      controller.current?.abort();
      setValue("");
    };
  }, [customerId]);
  const selectId = `customer-reveal-${field}-purpose`;
  const label = fieldLabels[field];
  if (!masked) return <p>{label}: chưa có.</p>;
  const run = async () => {
    const chosen = contactRevealPurposes.find((item) => item === purpose);
    if (!chosen || busy) return;
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;
    setBusy(true);
    setError("");
    try {
      const result = await reveal(customerId, { field, purpose: chosen }, next.signal);
      if (!next.signal.aborted) {
        focusAfterChange.current = true;
        setValue(result.value);
      }
    } catch (caught) {
      if (!next.signal.aborted) setError(customerDetailError(caught, "reveal"));
    } finally {
      if (!next.signal.aborted) setBusy(false);
    }
  };
  return (
    <div className="platform-admin__customer-reveal">
      <p>
        {label}: <strong>{value || masked}</strong>
      </p>
      {value ? (
        <button
          ref={hideControl}
          type="button"
          onClick={() => {
            focusAfterChange.current = true;
            setValue("");
            setPurpose("");
          }}
        >
          Ẩn {label.toLowerCase()}
        </button>
      ) : (
        <>
          <label htmlFor={selectId}>Mục đích xem {label.toLowerCase()}</label>
          <select
            ref={purposeControl}
            id={selectId}
            value={purpose}
            disabled={busy}
            onChange={(event) => setPurpose(event.target.value)}
          >
            <option value="">Chọn mục đích</option>
            {contactRevealPurposes.map((item) => (
              <option key={item} value={item}>
                {purposeLabels[item]}
              </option>
            ))}
          </select>
          <button type="button" disabled={!purpose || busy} onClick={() => void run()}>
            Xem {label.toLowerCase()}
          </button>
        </>
      )}
      <p role="alert">{error}</p>
    </div>
  );
}

function CopyTenant({ id }: { id: string }) {
  const [status, setStatus] = useState("");
  return (
    <>
      <button
        type="button"
        onClick={() => {
          const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
          if (!clipboard) return setStatus(`Không sao chép được. Hãy chọn và sao chép mã: ${id}`);
          clipboard.writeText(id).then(
            () => setStatus("Đã sao chép mã không gian làm việc."),
            () => setStatus(`Không sao chép được. Hãy chọn và sao chép mã: ${id}`),
          );
        }}
      >
        Sao chép mã không gian làm việc
      </button>
      <span aria-live="polite">{status}</span>
    </>
  );
}

export function CustomerDetailBody({
  data,
  credits,
  reveal,
  onOpenCredit,
}: {
  data: AdminCustomerDetailV2;
  credits: Record<string, Remote<TenantWallets>>;
  reveal: CustomerDetailApi["reveal"];
  onOpenCredit?: (tenant: string) => void;
}) {
  const { customer, payments, usage, support } = data;
  const lives = new Map(data.livestreams.map((item) => [item.tenant_id, item]));
  const revenue = payments.paid_revenue_vnd;
  return (
    <>
      <section aria-labelledby="customer-detail-identity">
        <h4 id="customer-detail-identity">Thông tin khách hàng</h4>
        <p>
          <strong>{customer.name ?? "Chưa có tên"}</strong> ·{" "}
          {customer.active ? "Tài khoản đang bật" : "Tài khoản đang tắt"}
        </p>
        <p>Đăng ký: {datetime(customer.signup_at)}</p>
        <p>Trạng thái tài khoản cập nhật: {datetime(data.account_state_updated_at)}</p>
        <p>
          Đồng ý nhận email: {consentLabels[customer.email_consent]} · điện thoại:{" "}
          {consentLabels[customer.phone_consent]}
        </p>
        <ContactReveal
          customerId={customer.id}
          field="email"
          masked={customer.email_masked}
          reveal={reveal}
        />
        <ContactReveal
          customerId={customer.id}
          field="phone"
          masked={customer.phone_masked}
          reveal={reveal}
        />
        <p role="note">Mỗi lần xem email hoặc số điện thoại đều được ghi nhật ký kiểm toán.</p>
      </section>
      <section aria-labelledby="customer-detail-payments">
        <h4 id="customer-detail-payments">Thanh toán</h4>
        {payments.availability === "available" ? (
          <ul>
            <li>Đơn hàng: {number(payments.transactions)}</li>
            <li>Đơn đã thanh toán: {number(payments.paid_orders)}</li>
            <li>
              Doanh thu đã thanh toán:{" "}
              {revenue.availability === "available" && revenue.value !== null
                ? `${number(revenue.value)} đ`
                : "Chưa có dữ liệu"}
            </li>
            <li>
              Thanh toán gần nhất:{" "}
              {customer.last_paid_at ? datetime(customer.last_paid_at) : "Chưa thanh toán"}
            </li>
          </ul>
        ) : (
          <p>Chưa có dữ liệu thanh toán.</p>
        )}
      </section>
      <section aria-labelledby="customer-detail-workspaces">
        <h4 id="customer-detail-workspaces">Cửa hàng, gói và ví</h4>
        {customer.workspaces.length ? (
          <ul>
            {customer.workspaces.map((workspace) => {
              const balance = credits[workspace.id];
              const live = lives.get(workspace.id);
              return (
                <li key={workspace.id}>
                  <strong>{workspace.name}</strong> · {roleLabels[workspace.role] ?? workspace.role}
                  <br />
                  Không gian làm việc: <code>{workspace.id}</code>
                  {workspace.subscriptions.map((plan, index) => (
                    <div key={index}>
                      Gói: {plan.plan_name} · {statusLabels[plan.status] ?? plan.status}
                    </div>
                  ))}
                  <div>
                    Ví của khách:{" "}
                    {balance?.kind === "ready" ? (
                      <WalletBalances wallets={balance.data} />
                    ) : balance?.kind === "error" ? (
                      balance.message
                    ) : balance?.kind === "loading" ? (
                      "Đang tải..."
                    ) : (
                      "Chưa tải"
                    )}
                  </div>
                  <div>
                    Livestream:{" "}
                    {live && live.availability === "available"
                      ? `${number(live.started_sessions)} lượt bắt đầu${
                          live.last_started_at ? `, gần nhất ${datetime(live.last_started_at)}` : ""
                        }`
                      : "Chưa có dữ liệu"}
                  </div>
                  <CopyTenant id={workspace.id} />
                  {onOpenCredit ? (
                    <button type="button" onClick={() => onOpenCredit(workspace.id)}>
                      Cấp ví cho không gian làm việc này
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p>Chưa có cửa hàng.</p>
        )}
        {customer.workspaces_has_more || customer.subscriptions_has_more ? (
          <p>Danh sách cửa hàng hoặc gói chưa đầy đủ.</p>
        ) : null}
        {customer.workspaces.length > creditReadLimit ? (
          <p>Chỉ tự động tải số dư ví của {creditReadLimit} cửa hàng đầu tiên.</p>
        ) : null}
      </section>
      <section aria-labelledby="customer-detail-usage">
        <h4 id="customer-detail-usage">Hoạt động sử dụng</h4>
        <p>
          {usage.availability === "available" && usage.active_in_window !== null
            ? usage.active_in_window
              ? "Có hoạt động sản phẩm trong 30 ngày gần nhất."
              : "Không có hoạt động sản phẩm trong 30 ngày gần nhất."
            : "Chưa có dữ liệu hoạt động."}
        </p>
      </section>
      <section aria-labelledby="customer-detail-support">
        <h4 id="customer-detail-support">Hỗ trợ và phản hồi</h4>
        {support.availability === "available" ? (
          <ul>
            <li>Yêu cầu liên hệ: {number(support.inquiries)}</li>
            <li>Hội thoại: {number(support.conversations)}</li>
            <li>Phản hồi: {number(support.feedback)}</li>
            <li>
              Ca hỗ trợ: {support.cases.availability === "available" ? "Có" : "Chưa có dữ liệu"}
            </li>
          </ul>
        ) : (
          <p>Chưa có dữ liệu hỗ trợ.</p>
        )}
      </section>
    </>
  );
}

export function CustomerDetailPanel({
  customerId,
  api,
  onClose,
  onOpenCredit,
}: {
  customerId: string;
  api: CustomerDetailApi;
  onClose: () => void;
  onOpenCredit?: (tenant: string) => void;
}) {
  const [detail, setDetail] = useState<Remote<AdminCustomerDetailV2>>({ kind: "loading" });
  const [credits, setCredits] = useState<Record<string, Remote<TenantWallets>>>({});
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
  }, [customerId]);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setDetail({ kind: "loading" });
    setCredits({});
    api.read(customerId, signal).then(
      (data) => {
        if (signal.aborted) return;
        setDetail({ kind: "ready", data });
        const tenants = data.customer.workspaces.slice(0, creditReadLimit).map((item) => item.id);
        setCredits(Object.fromEntries(tenants.map((id) => [id, { kind: "loading" }])));
        for (const tenant of tenants)
          api.wallets(tenant, signal).then(
            (summary) => {
              if (!signal.aborted)
                setCredits((prev) => ({ ...prev, [tenant]: { kind: "ready", data: summary } }));
            },
            () => {
              if (!signal.aborted)
                setCredits((prev) => ({
                  ...prev,
                  [tenant]: { kind: "error", message: "Chưa đọc được số dư các ví." },
                }));
            },
          );
      },
      (error) => {
        if (!signal.aborted)
          setDetail({ kind: "error", message: customerDetailError(error, "read") });
      },
    );
    return () => controller.abort();
  }, [api, customerId]);
  return (
    <aside
      className="platform-admin__customer-detail"
      aria-labelledby="customer-detail-title"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="platform-admin__customer-detail-head">
        <h3 id="customer-detail-title" ref={title} tabIndex={-1}>
          Chi tiết khách hàng
        </h3>
        <button type="button" onClick={onClose}>
          Đóng
        </button>
      </div>
      <div aria-live="polite" aria-busy={detail.kind === "loading"}>
        {detail.kind === "loading" ? <p>Đang tải chi tiết khách hàng...</p> : null}
        {detail.kind === "error" ? <p role="alert">{detail.message}</p> : null}
      </div>
      {detail.kind === "ready" ? (
        <CustomerDetailBody
          key={detail.data.customer.id}
          data={detail.data}
          credits={credits}
          reveal={api.reveal}
          onOpenCredit={onOpenCredit}
        />
      ) : null}
    </aside>
  );
}
