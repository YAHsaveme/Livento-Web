import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";
import { vnd } from "../components/metricFormatting";
import type { PlansApi } from "../planAdminApi";
import {
  PlanApiError,
  emptyPlanForm,
  planErrorText,
  planFormProblem,
  planPatchFromForm,
  planToForm,
  priceChanged,
  type AdminPlan,
  type PlanForm,
} from "../planAdminContracts";
import { useAdminQuery } from "../useAdminQuery";

const count = (n: number) => n.toLocaleString("vi-VN");

/** Native modal dialog: focus moves in, Escape closes, focus goes back to the button that opened it. */
export function Modal({
  id,
  title,
  onClose,
  locked = false,
  children,
}: {
  id: string;
  title: string;
  onClose: () => void;
  /** While true Escape does not close the dialog (a save is in flight). */
  locked?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="platform-admin__dialog"
      aria-labelledby={id}
      // A stale close event (StrictMode remount) must not close a dialog that is open again.
      onClose={() => {
        if (!ref.current?.open) onClose();
      }}
      onCancel={(e) => {
        if (locked) e.preventDefault();
      }}
    >
      <h3 id={id}>{title}</h3>
      {children}
    </dialog>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label>
      {label}
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  );
}

function PlanFormDialog({
  mode,
  plan,
  plans,
  api,
  onClose,
  onSaved,
  onStale,
  onSettled,
}: {
  mode: "create" | "edit";
  plan?: AdminPlan;
  plans: AdminPlan[];
  api: PlansApi;
  onClose: () => void;
  onSaved: (message: string) => void;
  onStale: () => void;
  /** Runs after every save attempt, success or not, so the list never stays stale. */
  onSettled: () => void;
}) {
  // The edit dialog owns the plan version it edits; a 409 replaces it with the server's current one.
  const [base, setBase] = useState(plan);
  const inFlight = useRef(false);
  const [form, setForm] = useState<PlanForm>(plan ? planToForm(plan) : emptyPlanForm);
  const [step, setStep] = useState<"edit" | "confirm">("edit");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const set = (patch: Partial<PlanForm>) => setForm({ ...form, ...patch });
  const dayPlan = !base || base.billing_period_unit === "day";
  const patch = base ? planPatchFromForm(base, form) : {};
  const text = (key: keyof PlanForm, label: string, extra: Record<string, unknown> = {}) => (
    <Field label={label}>
      <input
        value={form[key]}
        onChange={(e) => set({ [key]: e.target.value })}
        disabled={busy}
        {...extra}
      />
    </Field>
  );
  const num = (key: keyof PlanForm, label: string, max: number, min = 0, hint?: string) => (
    <Field label={label} hint={hint}>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={form[key]}
        onChange={(e) => set({ [key]: e.target.value })}
        disabled={busy}
      />
    </Field>
  );
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || inFlight.current) return;
    const problem = planFormProblem(form, mode, dayPlan);
    if (problem) return setError(problem);
    if (base && Object.keys(patch).length === 0) return setError("Chưa có thay đổi nào để lưu.");
    if (base && priceChanged(patch) && step === "edit") {
      setError("");
      return setStep("confirm");
    }
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      if (base) await api.update(base, patch);
      else await api.create(form);
      onSaved(
        mode === "create"
          ? `Đã tạo gói ${form.code} (chưa bật, chưa mở bán).`
          : `Đã lưu gói ${base!.code}.`,
      );
    } catch (e) {
      setError(planErrorText(e));
      if (e instanceof PlanApiError && e.status === 409 && e.code === "PLAN_VERSION_CONFLICT") {
        setStep("edit");
        if (base && e.current) {
          // Show the values the server holds now; the next save is based on that version.
          setBase(e.current);
          setForm(planToForm(e.current));
          setError("Gói vừa được người khác sửa. Đã tải giá trị mới nhất, kiểm tra rồi lưu lại.");
        } else setStale(true);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
      onSettled();
    }
  }
  const title = mode === "create" ? "Tạo gói mới" : `Sửa gói ${base!.code}`;
  return (
    <Modal id="plan-dialog-title" title={title} onClose={onClose} locked={busy}>
      <form onSubmit={submit} aria-busy={busy}>
        {step === "confirm" && base ? (
          <div role="group" aria-labelledby="plan-price-confirm">
            <p id="plan-price-confirm">
              <strong>Xác nhận đổi giá:</strong> {vnd(base.amount_vnd)} thành{" "}
              {vnd(Number(form.amount_vnd))}.
            </p>
            <p>
              Giá mới chỉ áp dụng cho đơn mua sau này. Đơn đã mua giữ nguyên giá, số phút, số lượt
              và hạn dùng lúc thanh toán.
            </p>
          </div>
        ) : (
          <>
            {mode === "create" ? (
              <>
                {text("code", "Mã gói", { required: true, maxLength: 50, autoComplete: "off" })}
                <small>Không đổi được sau khi tạo. Ví dụ: pro-3-thang.</small>
              </>
            ) : null}
            {text("name", "Tên gói", { required: true, maxLength: 120 })}
            <Field label="Mô tả">
              <textarea
                rows={2}
                maxLength={500}
                value={form.description}
                onChange={(e) => set({ description: e.target.value })}
                disabled={busy}
              />
            </Field>
            {num("amount_vnd", "Giá (đồng)", 1_000_000_000)}
            {dayPlan ? (
              num(
                "validity_days",
                "Hiệu lực (ngày)",
                365,
                1,
                "Phút và lượt hết hạn theo số ngày này.",
              )
            ) : (
              <p>Hiệu lực của gói này theo chu kỳ thanh toán, không sửa ở đây.</p>
            )}
            {num("live_minutes", "Số phút live", 525_600)}
            {num("photo_units", "Số lượt ảnh", 1_000_000)}
            {num("video_units", "Số lượt video", 1_000_000)}
            {mode === "create" ? (
              <Field
                label="Sao chép quyền lợi từ gói"
                hint="Cần chọn để sau này bật gói và mở bán được."
              >
                <select
                  value={form.copy_entitlements_from}
                  onChange={(e) => set({ copy_entitlements_from: e.target.value })}
                  disabled={busy}
                >
                  <option value="">Không sao chép</option>
                  {plans.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.code} · {p.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            {mode === "create" ? (
              <p>
                Gói mới được tạo ở trạng thái tắt và chưa mở bán. Bật ở bảng gói sau khi kiểm tra.
              </p>
            ) : null}
          </>
        )}
        {error ? (
          <p role="alert" className="platform-admin__error">
            {error}
          </p>
        ) : null}
        <div className="platform-admin__dialog-actions">
          {stale ? (
            <button type="button" onClick={onStale}>
              Tải lại danh sách
            </button>
          ) : (
            <button type="submit" disabled={busy}>
              {busy
                ? "Đang lưu…"
                : step === "confirm"
                  ? "Xác nhận đổi giá"
                  : mode === "create"
                    ? "Tạo gói"
                    : "Lưu thay đổi"}
            </button>
          )}
          {step === "confirm" ? (
            <button
              type="button"
              className="platform-admin__ghost"
              onClick={() => setStep("edit")}
              disabled={busy}
            >
              Quay lại
            </button>
          ) : null}
          <button type="button" className="platform-admin__ghost" onClick={onClose} disabled={busy}>
            Đóng
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function PlansView({
  token,
  api,
  preview = false,
}: {
  token: string;
  api: PlansApi;
  preview?: boolean;
}) {
  const [reload, setReload] = useState(0);
  const [dialog, setDialog] = useState<"" | "create" | string>("");
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [busyCode, setBusyCode] = useState("");
  const lastPlans = useRef<AdminPlan[] | null>(null);
  const state = useAdminQuery({
    token,
    key: `plans|${reload}`,
    load: (signal) => api.list(signal),
  });
  const refresh = () => setReload((n) => n + 1);
  async function toggle(plan: AdminPlan, patch: Record<string, boolean>, done: string) {
    if (busyCode) return;
    setBusyCode(plan.code);
    setMessage("");
    setFailed(false);
    try {
      await api.update(plan, patch);
      setMessage(done);
    } catch (error) {
      setFailed(true);
      setMessage(planErrorText(error));
    } finally {
      setBusyCode("");
      refresh();
    }
  }
  // Keep showing the last loaded plans while a reload runs or fails (the dialogs depend on them).
  if (state.kind === "ready") lastPlans.current = state.data;
  const loaded = lastPlans.current;
  const plans = loaded ?? [];
  const reloadFailed =
    state.kind === "forbidden" || state.kind === "disabled" || state.kind === "unavailable";
  const editing = plans.find((p) => p.code === dialog);
  return (
    <section aria-labelledby="admin-plans-title">
      <h2 id="admin-plans-title">Gói</h2>
      <p>
        Giá, số phút, số lượt ảnh và video của từng gói. Thay đổi chỉ áp dụng cho đơn mua sau này;
        đơn đã mua giữ nguyên điều khoản lúc thanh toán. Mỗi thao tác được ghi nhật ký quản trị.
      </p>
      {preview ? <p role="note">Bản xem trước: dữ liệu mẫu, không ảnh hưởng gói thật.</p> : null}
      <div className="platform-admin__filters">
        <button type="button" onClick={() => setDialog("create")} disabled={loaded === null}>
          Tạo gói mới
        </button>
        <button type="button" className="platform-admin__ghost" onClick={refresh}>
          Tải lại danh sách
        </button>
      </div>
      <div
        role="status"
        aria-live="polite"
        className={failed ? "platform-admin__error" : undefined}
      >
        {message}
      </div>
      {loaded !== null && reloadFailed ? (
        <p role="alert" className="platform-admin__error">
          Chưa tải lại được danh sách. Đang hiển thị dữ liệu đã tải trước đó; bấm "Tải lại danh
          sách" để thử lại.
        </p>
      ) : null}
      {loaded === null ? (
        <AdminState
          kind={state.kind === "idle" || state.kind === "ready" ? "loading" : state.kind}
          onRetry={refresh}
          text={{
            forbidden: {
              title: "Chưa có quyền quản lý gói",
              detail: "Tài khoản này chưa được phép xem hoặc sửa các gói.",
            },
            disabled: {
              title: "Quản lý gói chưa được bật",
              detail: "Máy chủ chưa mở tính năng sửa gói. Liên hệ kỹ thuật để bật.",
            },
          }}
        />
      ) : plans.length === 0 ? (
        <p role="status">Chưa có gói nào.</p>
      ) : (
        <DataTable<AdminPlan>
          caption="Danh sách gói"
          label="Danh sách gói"
          rows={plans}
          rowKey={(p) => p.code}
          columns={[
            { key: "code", label: "Mã", render: (p) => <code>{p.code}</code> },
            {
              key: "name",
              label: "Tên gói",
              render: (p) => <span className="platform-admin__wrap-text">{p.name}</span>,
            },
            { key: "price", label: "Giá", render: (p) => vnd(p.amount_vnd) },
            { key: "minutes", label: "Phút live", render: (p) => count(p.live_minutes) },
            { key: "photo", label: "Lượt ảnh", render: (p) => count(p.photo_units) },
            { key: "video", label: "Lượt video", render: (p) => count(p.video_units) },
            {
              key: "validity",
              label: "Hiệu lực",
              render: (p) =>
                p.validity_days > 0 ? `${count(p.validity_days)} ngày` : "Theo chu kỳ",
            },
            {
              key: "active",
              label: "Đang bật",
              render: (p) => (
                <label>
                  <input
                    type="checkbox"
                    checked={p.is_active}
                    disabled={Boolean(busyCode)}
                    onChange={(e) =>
                      toggle(
                        p,
                        { is_active: e.target.checked },
                        e.target.checked
                          ? `Đã bật gói ${p.code}.`
                          : `Đã tắt gói ${p.code} và đóng bán.`,
                      )
                    }
                  />
                  <span className="platform-admin__sr-only">Bật gói {p.code}</span>
                  {p.is_active ? "Bật" : "Tắt"}
                </label>
              ),
            },
            {
              key: "checkout",
              label: "Mở bán",
              render: (p) => (
                <label>
                  <input
                    type="checkbox"
                    checked={p.checkout_enabled}
                    disabled={Boolean(busyCode) || !p.is_active}
                    onChange={(e) =>
                      toggle(
                        p,
                        { checkout_enabled: e.target.checked },
                        e.target.checked
                          ? `Đã mở bán gói ${p.code}.`
                          : `Đã đóng bán gói ${p.code}.`,
                      )
                    }
                  />
                  <span className="platform-admin__sr-only">Mở bán gói {p.code}</span>
                  {p.checkout_enabled ? "Đang bán" : "Chưa bán"}
                </label>
              ),
            },
            {
              key: "edit",
              label: "Thao tác",
              render: (p) => (
                <button
                  type="button"
                  className="platform-admin__ghost"
                  onClick={() => setDialog(p.code)}
                >
                  Sửa<span className="platform-admin__sr-only"> gói {p.code}</span>
                </button>
              ),
            },
          ]}
        />
      )}
      {dialog === "create" ? (
        <PlanFormDialog
          mode="create"
          plans={plans}
          api={api}
          onClose={() => setDialog("")}
          onStale={() => setDialog("")}
          onSettled={refresh}
          onSaved={(m) => {
            setDialog("");
            setMessage(m);
            setFailed(false);
          }}
        />
      ) : null}
      {editing ? (
        <PlanFormDialog
          key={editing.code}
          mode="edit"
          plan={editing}
          plans={plans}
          api={api}
          onClose={() => setDialog("")}
          onStale={() => setDialog("")}
          onSettled={refresh}
          onSaved={(m) => {
            setDialog("");
            setMessage(m);
            setFailed(false);
          }}
        />
      ) : null}
    </section>
  );
}
