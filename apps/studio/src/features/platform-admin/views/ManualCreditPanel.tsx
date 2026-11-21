import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createCreditCommand,
  dispatchCreditCommand,
  readCreditCommand,
  readTenantCreditSummary,
  readTenantWallets,
  reconcileCreditCommand,
} from "../client";
import {
  creditCommandFinished,
  creditGranted,
  type CreditAction,
  type CreditCommand,
  type CreditWallet,
} from "../creditContracts";
import { createCreditWorkflow, creditActionError, emptyCreditState } from "../creditWorkflow";
import { hasPlatformClaim, platformSession } from "../session";
import { walletLabels, type TenantWallets } from "../walletContracts";
import { readWorkspaceChoices } from "../workspacePickerApi";
import { isWorkspaceUuid } from "../workspacePicker";
import { WalletBalances } from "./WalletBalances";
import { WorkspacePicker } from "./WorkspacePicker";

const actionLabels: Record<CreditAction, string> = {
  grant: "Cấp thêm",
  deduct: "Trừ bớt",
  refund: "Hoàn lại",
};
const amountLabels: Record<CreditWallet, string> = {
  minutes: "Số phút live",
  photo: "Số lượt ảnh",
  video: "Số lượt video",
};
// A date picked in the operator's calendar means the end of that day in Vietnam.
const endOfDay = (day: string) => `${day}T23:59:59+07:00`;
const amountText = (c: CreditCommand) =>
  c.wallet === "minutes"
    ? c.trial
      ? `${c.minutes} phút live (dùng thử)`
      : `${c.minutes} phút live`
    : `${c.units} ${walletLabels[c.wallet].toLowerCase()}`;

const dayOf = (iso: string) =>
  new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
// What the command does to expiry, in the server's terms.
function expiryText(c: CreditCommand): string {
  if (c.action === "deduct") return "Trừ từ lô sắp hết hạn trước; không tạo lô mới.";
  if (c.action === "refund" && c.consume_key)
    return "Trả về đúng các lô đã bị trừ bởi lượt tiêu đó, giữ hạn của các lô này.";
  const base =
    c.expires_at !== undefined
      ? `Hết hạn ngày ${dayOf(c.expires_at)}.`
      : c.validity_seconds !== undefined
        ? `Hạn ${Math.round(c.validity_seconds / 86400)} ngày kể từ lúc thực hiện.`
        : "Không hết hạn.";
  return c.action === "refund" ? `Tạo một lô mới. ${base}` : base;
}

export function ManualCreditPanel({
  token,
  preview = false,
  initialTenant = "",
}: {
  token: string;
  preview?: boolean;
  initialTenant?: string;
}) {
  const [state, setState] = useState(emptyCreditState);
  const [tenant, setTenant] = useState(initialTenant);
  const [wallet, setWallet] = useState<CreditWallet>("minutes");
  const [action, setAction] = useState<CreditAction>("grant");
  const [trial, setTrial] = useState(false);
  const [duplicateTrial, setDuplicateTrial] = useState(false);
  const [amount, setAmount] = useState("");
  const [expiry, setExpiry] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [validation, setValidation] = useState("");
  const [wallets, setWallets] = useState<TenantWallets | null>(null);
  const [walletsError, setWalletsError] = useState(false);
  const review = useRef<HTMLHeadingElement>(null);
  const workflow = useMemo(() => {
    const guard = () => {
      if (preview || platformSession.read() !== token || !hasPlatformClaim(token))
        throw Error("CREDIT_SESSION_CHANGED");
    };
    return createCreditWorkflow(
      {
        summary: (tenant, signal) => {
          guard();
          return readTenantCreditSummary(token, tenant, signal);
        },
        create: (input, signal) => {
          guard();
          return createCreditCommand(token, input, signal);
        },
        dispatch: (command, signal) => {
          guard();
          return dispatchCreditCommand(token, command, signal);
        },
        reconcile: (command, signal) => {
          guard();
          return reconcileCreditCommand(token, command, signal);
        },
        read: (id, signal) => {
          guard();
          return readCreditCommand(token, id, signal);
        },
      },
      (next) => {
        if (!preview && platformSession.read() === token && hasPlatformClaim(token)) setState(next);
      },
      preview,
    );
  }, [token, preview]);
  useEffect(() => () => workflow.cancel(), [workflow]);
  useEffect(() => {
    setConfirmed(false);
    if (state.command) review.current?.focus();
  }, [state.command]);
  // The three balances shown beside the form: read after the lookup and again after the command settles.
  const settled = state.command ? state.command.status : "";
  useEffect(() => {
    if (!state.before || !state.tenant || preview) {
      setWallets(null);
      return;
    }
    const controller = new AbortController();
    setWalletsError(false);
    readTenantWallets(token, state.tenant, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setWallets(data);
      },
      () => {
        if (!controller.signal.aborted) setWalletsError(true);
      },
    );
    return () => controller.abort();
  }, [token, preview, state.before, state.tenant, settled, state.after]);
  const perform = (action: () => Promise<void>) => {
    setValidation("");
    void action().catch((error) => setValidation(creditActionError(error)));
  };
  const command = state.command;
  const loadWorkspaces = useCallback(
    (signal: AbortSignal, search?: string) =>
      preview ? Promise.resolve([]) : readWorkspaceChoices(token, signal, search),
    [token, preview],
  );
  // Picking a workspace reads its balances straight away; the button below only retries.
  const lockedForm = preview || state.busy || !!command || state.uncertain;
  const pickTenant = (id: string) => {
    setTenant(id);
    if (state.before && !command) workflow.cancel();
    if (isWorkspaceUuid(id) && !lockedForm) perform(() => workflow.lookup(id));
  };
  const disabled = preview || state.busy;
  const minutesWallet = wallet === "minutes";
  const showTrial = minutesWallet && action === "grant";
  const showExpiry = !trial && action !== "deduct";
  return (
    <section
      className="platform-admin__manual-credit"
      aria-labelledby="admin-manual-credit-title"
      aria-busy={state.busy}
    >
      <h3 id="admin-manual-credit-title">Cấp hoặc điều chỉnh ví thủ công</h3>
      <p>
        Mỗi lệnh làm việc với một ví: phút live, lượt ảnh hoặc lượt video. Ba ví tách riêng, không
        đổi qua lại. Tạo lệnh để xem lại trước; số dư chỉ đổi khi xác nhận ở bước 3. Không nhập
        thông tin liên hệ riêng tư vào lý do.
      </p>
      {preview ? (
        <p role="note">
          Bản xem trước: tra cứu và thao tác ghi bị vô hiệu hóa; không đổi số dư thật.
        </p>
      ) : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          perform(() => workflow.lookup(tenant.trim()));
        }}
      >
        <h4 id="admin-credit-step1">Bước 1: Chọn không gian làm việc và đọc số dư</h4>
        <WorkspacePicker
          value={tenant}
          onChange={pickTenant}
          load={loadWorkspaces}
          disabled={disabled || !!command || state.uncertain}
          hint="Chọn không gian làm việc theo tên hoặc dán mã đầy đủ. Số dư tự hiện sau khi chọn."
        />
        <button type="submit" disabled={disabled || !!command || state.uncertain || !tenant}>
          Đọc số dư các ví
        </button>
      </form>
      <div role="status" aria-live="polite" aria-atomic="true">
        {state.busy ? "Đang xử lý…" : validation || state.error}
      </div>
      {state.before ? (
        <div>
          <strong>Số dư hiện tại</strong>
          {wallets ? (
            <WalletBalances wallets={wallets} />
          ) : (
            <p>{walletsError ? "Chưa đọc được số dư các ví." : "Đang đọc số dư các ví…"}</p>
          )}
        </div>
      ) : null}
      {!command ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            perform(() =>
              workflow.create(Number(amount), reason, {
                ...(minutesWallet ? {} : { wallet }),
                ...(action === "grant" ? {} : { action }),
                ...(trial
                  ? { trial: true, ...(duplicateTrial ? { confirm_duplicate_trial: true } : {}) }
                  : {}),
                ...(showExpiry && expiry ? { expires_at: endOfDay(expiry) } : {}),
              }),
            );
          }}
        >
          <fieldset
            disabled={disabled || state.uncertain || !state.before}
            className="platform-admin__credit-step"
            data-locked={!state.before || undefined}
          >
            <legend>Bước 2: Tạo lệnh nháp</legend>
            {!state.before ? (
              <p role="note">
                Chọn không gian làm việc để bắt đầu. Biểu mẫu này mở sau khi đọc được số dư.
              </p>
            ) : null}
            <label htmlFor="admin-credit-wallet">Ví</label>
            <select
              id="admin-credit-wallet"
              value={wallet}
              onChange={(e) => {
                const next = e.target.value as CreditWallet;
                setWallet(next);
                setTrial(false);
                setDuplicateTrial(false);
                if (next === "minutes" && action === "refund") setAction("grant");
              }}
            >
              {(Object.keys(walletLabels) as CreditWallet[]).map((kind) => (
                <option key={kind} value={kind}>
                  {walletLabels[kind]}
                </option>
              ))}
            </select>
            <label htmlFor="admin-credit-action">Thao tác</label>
            <select
              id="admin-credit-action"
              value={action}
              onChange={(e) => {
                setAction(e.target.value as CreditAction);
                setTrial(false);
                setDuplicateTrial(false);
              }}
            >
              {(Object.keys(actionLabels) as CreditAction[])
                .filter((kind) => kind !== "refund" || !minutesWallet)
                .map((kind) => (
                  <option key={kind} value={kind}>
                    {actionLabels[kind]}
                  </option>
                ))}
            </select>
            {showTrial ? (
              <label htmlFor="admin-credit-trial">
                <input
                  id="admin-credit-trial"
                  type="checkbox"
                  checked={trial}
                  onChange={(e) => {
                    setTrial(e.target.checked);
                    setDuplicateTrial(false);
                  }}
                />
                Gói dùng thử: hệ thống cấp 10 phút live, hạn 7 ngày
              </label>
            ) : null}
            {trial ? (
              <label htmlFor="admin-credit-trial-dup">
                <input
                  id="admin-credit-trial-dup"
                  type="checkbox"
                  checked={duplicateTrial}
                  onChange={(e) => setDuplicateTrial(e.target.checked)}
                />
                Xác nhận cấp dùng thử trùng (chỉ đánh dấu khi khách đã từng dùng thử)
              </label>
            ) : (
              <>
                <label htmlFor="admin-credit-minutes">{amountLabels[wallet]}</label>
                <input
                  id="admin-credit-minutes"
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </>
            )}
            {showExpiry ? (
              <>
                <label htmlFor="admin-credit-expiry">Hạn dùng (không bắt buộc)</label>
                <input
                  id="admin-credit-expiry"
                  type="date"
                  value={expiry}
                  onChange={(e) => setExpiry(e.target.value)}
                />
              </>
            ) : null}
            <label htmlFor="admin-credit-reason">Lý do</label>
            <input
              id="admin-credit-reason"
              required
              minLength={3}
              maxLength={64}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <button type="submit">Tạo nháp để xem lại</button>
          </fieldset>
        </form>
      ) : null}
      {command ? (
        <section aria-labelledby="admin-credit-review-title">
          <h4 ref={review} tabIndex={-1} id="admin-credit-review-title">
            Bước 3: Xem lại và xác nhận
          </h4>
          <dl className="platform-admin__wrap-text">
            <dt>Không gian làm việc</dt>
            <dd>{command.tenant_id}</dd>
            <dt>Mã lệnh</dt>
            <dd>{command.id}</dd>
            <dt>Ví</dt>
            <dd>{walletLabels[command.wallet]}</dd>
            <dt>Thao tác</dt>
            <dd>{actionLabels[command.action]}</dd>
            <dt>Số lượng</dt>
            <dd>{amountText(command)}</dd>
            <dt>Hạn của lô</dt>
            <dd>{expiryText(command)}</dd>
            {command.consume_key ? (
              <>
                <dt>Hoàn theo lượt đã tiêu</dt>
                <dd>{command.consume_key}</dd>
              </>
            ) : null}
            {command.ref ? (
              <>
                <dt>Tham chiếu</dt>
                <dd>{command.ref}</dd>
              </>
            ) : null}
            {command.duplicate_trial_confirmed ? (
              <>
                <dt>Dùng thử trùng</dt>
                <dd>Đã xác nhận cấp trùng</dd>
              </>
            ) : null}
            <dt>Lý do</dt>
            <dd>{command.reason}</dd>
            <dt>Trạng thái nguồn</dt>
            <dd>{command.status}</dd>
          </dl>
          {command.status === "draft" ? (
            <>
              <label htmlFor="admin-credit-confirm">
                <input
                  id="admin-credit-confirm"
                  type="checkbox"
                  checked={confirmed}
                  disabled={disabled || state.uncertain}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                Tôi xác nhận không gian làm việc, ví, số lượng và lý do; thao tác này đổi số dư
                thật.
              </label>
              <button
                type="button"
                disabled={disabled || !confirmed || state.uncertain}
                onClick={() => perform(() => workflow.dispatch(confirmed))}
              >
                Xác nhận thực hiện
              </button>
            </>
          ) : null}
          {command.status === "pending_reconciliation" || command.status === "dispatching" ? (
            <>
              <p role="alert">
                Chưa xác định kết quả. Số dư có thể đã được ghi nhận. Đây không phải thành công hay
                thất bại. Không tạo lệnh mới. Với lệnh đang gửi, chờ ít nhất 2 phút trước khi đối
                soát.
              </p>
              <button
                type="button"
                disabled={disabled || state.uncertain}
                onClick={() => perform(() => workflow.reconcile())}
              >
                Đối soát lệnh này
              </button>
            </>
          ) : null}
          {creditGranted(command) ? (
            <p role="status">
              Nguồn xác nhận đã thực hiện
              {command.status === "replayed" ? " (lệnh đã được ghi nhận trước đó)" : ""}.
            </p>
          ) : null}
          {command.status === "rejected" || command.status === "failed" ? (
            <p role="alert">
              Lệnh bị từ chối hoặc thất bại theo trạng thái nguồn (ví dụ trừ quá số dư hiện có).
            </p>
          ) : null}
          <button
            type="button"
            disabled={disabled}
            onClick={() => perform(() => workflow.refresh())}
          >
            Đọc lại trạng thái và số dư
          </button>
          {creditCommandFinished(command) && !state.uncertain ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                perform(async () => {
                  await workflow.startNew();
                  setAmount("");
                  setReason("");
                  setExpiry("");
                  setTrial(false);
                  setDuplicateTrial(false);
                  setConfirmed(false);
                })
              }
            >
              Tạo lệnh mới
            </button>
          ) : null}
        </section>
      ) : null}
      {state.uncertain && !command ? (
        <>
          <p role="alert">
            Chưa xác định kết quả tạo nháp. Đây không phải thành công hay thất bại. Hệ thống dùng
            lại lệnh chưa xử lý xong của không gian làm việc, nên đọc số dư và tạo nháp lại cho cùng
            không gian làm việc sẽ hiện lệnh đó thay vì tạo lệnh thứ hai.
          </p>
          <button
            type="button"
            disabled={disabled}
            onClick={() => perform(() => workflow.discardUncertainCreate())}
          >
            Bỏ trạng thái cục bộ để tra cứu lại (không gửi yêu cầu)
          </button>
        </>
      ) : null}
    </section>
  );
}
