import { useEffect, useMemo, useRef, useState } from "react";
import {
  createCreditCommand,
  dispatchCreditCommand,
  readCreditCommand,
  readTenantCreditSummary,
  reconcileCreditCommand,
} from "../client";
import { creditCommandFinished, creditGranted, type CreditSummary } from "../creditContracts";
import { createCreditWorkflow, creditActionError, emptyCreditState } from "../creditWorkflow";
import { hasPlatformClaim, platformSession } from "../session";

const balance = (s: CreditSummary) =>
  `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 }).format(s.balance_ms / 60000)} phút`;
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
  const [minutes, setMinutes] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [validation, setValidation] = useState("");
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
  const perform = (action: () => Promise<void>) => {
    setValidation("");
    void action().catch((error) => setValidation(creditActionError(error)));
  };
  const command = state.command;
  const disabled = preview || state.busy;
  return (
    <section
      className="platform-admin__manual-credit"
      aria-labelledby="admin-manual-credit-title"
      aria-busy={state.busy}
    >
      <h3 id="admin-manual-credit-title">Cấp Live Credit thủ công</h3>
      <p>
        Tạo lệnh để xem lại trước. Credit chỉ được gửi khi xác nhận cấp ở bước 2. Không nhập thông
        tin liên hệ riêng tư vào lý do.
      </p>
      {preview ? (
        <p role="note">
          Bản xem trước: tra cứu và thao tác ghi bị vô hiệu hóa; không gửi cấp credit thật.
        </p>
      ) : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          perform(() => workflow.lookup(tenant.trim()));
        }}
      >
        <label htmlFor="admin-credit-tenant">Mã doanh nghiệp (UUID)</label>
        <input
          id="admin-credit-tenant"
          value={tenant}
          onChange={(e) => {
            setTenant(e.target.value);
            if (state.before && !command) workflow.cancel();
          }}
          required
          autoComplete="off"
          spellCheck={false}
          disabled={disabled || !!command || state.uncertain}
          aria-describedby="admin-credit-tenant-help"
        />
        <p id="admin-credit-tenant-help">
          Nhập UUID tenant cụ thể để đọc số dư; không tra cứu bằng email hoặc số điện thoại.
        </p>
        <button type="submit" disabled={disabled || !!command || state.uncertain}>
          Đọc số dư hiện tại
        </button>
      </form>
      {state.before ? (
        <p>
          Số dư trước: <strong>{balance(state.before)}</strong>
        </p>
      ) : null}
      {state.before && !command ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            perform(() => workflow.create(Number(minutes), reason));
          }}
        >
          <fieldset disabled={disabled || state.uncertain}>
            <legend>Bước 1: Tạo lệnh nháp</legend>
            <label htmlFor="admin-credit-minutes">Số phút cấp</label>
            <input
              id="admin-credit-minutes"
              type="number"
              min="1"
              step="1"
              required
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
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
            Bước 2: Xem lại lệnh cấp
          </h4>
          <dl className="platform-admin__wrap-text">
            <dt>Tenant</dt>
            <dd>{command.tenant_id}</dd>
            <dt>Mã lệnh</dt>
            <dd>{command.id}</dd>
            <dt>Số phút</dt>
            <dd>{command.minutes}</dd>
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
                Tôi xác nhận tenant, số phút và lý do; thao tác này cấp credit thật.
              </label>
              <button
                type="button"
                disabled={disabled || !confirmed || state.uncertain}
                onClick={() => perform(() => workflow.dispatch(confirmed))}
              >
                Xác nhận cấp Live Credit
              </button>
            </>
          ) : null}
          {command.status === "pending_reconciliation" || command.status === "dispatching" ? (
            <>
              <p role="alert">
                Chưa xác định kết quả cấp credit. Credit có thể đã được ghi nhận. Đây không phải
                thành công hay thất bại. Không tạo cấp phát mới. Với lệnh đang gửi, chờ ít nhất 2
                phút trước khi đối soát.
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
              Nguồn xác nhận credit đã được cấp
              {command.status === "replayed" ? " (lệnh đã được ghi nhận trước đó)" : ""}.
            </p>
          ) : null}
          {command.status === "rejected" || command.status === "failed" ? (
            <p role="alert">Lệnh bị từ chối hoặc thất bại theo trạng thái nguồn.</p>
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
                  setMinutes("");
                  setReason("");
                  setConfirmed(false);
                })
              }
            >
              Tạo lần cấp mới
            </button>
          ) : null}
        </section>
      ) : null}
      {state.after ? (
        <p>
          Số dư sau: <strong>{balance(state.after)}</strong>
        </p>
      ) : null}
      <div role="status" aria-live="polite" aria-atomic="true">
        {state.busy ? "Đang xử lý…" : validation || state.error}
      </div>
      {state.uncertain && !command ? (
        <>
          <p role="alert">
            Chưa xác định kết quả tạo nháp. Đây không phải thành công hay thất bại. Hệ thống dùng
            lại lệnh chưa xử lý xong của tenant, nên đọc số dư và tạo nháp lại cho cùng tenant sẽ
            hiện lệnh đó thay vì tạo lệnh thứ hai.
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
