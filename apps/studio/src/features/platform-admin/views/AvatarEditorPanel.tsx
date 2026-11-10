import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AvatarApiError,
  avatarErrorMessage,
  avatarFieldErrorMessage,
  avatarFormErrors,
  avatarGenderLabel,
  avatarLanguageLabel,
  avatarStatusBody,
  avatarTierLabel,
  avatarToForm,
  avatarWriteBody,
  emptyAvatarForm,
  type Avatar,
  type AvatarForm,
  type AvatarFormField,
  type AvatarHistoryEntry,
  type AvatarStatus,
} from "../avatarContracts";
import type { AvatarApi, AvatarWorkspace } from "../avatarApi";
import type { createAvatarWorkflow } from "../avatarWorkflow";
import { AvatarThumbnail } from "../components/AvatarThumbnail";
import { AvatarStatusPanel } from "./AvatarStatusPanel";

type Workflow = ReturnType<typeof createAvatarWorkflow>;
const actionLabel = { create: "Tạo", update: "Sửa", status: "Đổi trạng thái" } as const;

function Field({
  name,
  label,
  hint,
  error,
  children,
}: {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="platform-admin__avatar-field" data-field={name}>
      <label>
        {label}
        {children}
      </label>
      {hint ? <small id={`avatar-${name}-hint`}>{hint}</small> : null}
      {error ? (
        <small className="platform-admin__avatar-error" id={`avatar-${name}-error`}>
          {error}
        </small>
      ) : null}
    </div>
  );
}

export function AvatarEditorPanel({
  api,
  workflow,
  initial,
  template,
  onSaved,
  onClose,
  onDuplicate,
}: {
  api: AvatarApi;
  workflow: Workflow;
  initial: Avatar | null;
  template?: AvatarForm;
  onSaved: () => void;
  onClose: () => void;
  onDuplicate: (avatar: Avatar) => void;
}) {
  const [avatar, setAvatar] = useState<Avatar | null>(initial);
  const mode = avatar ? "edit" : "create";
  const [form, setForm] = useState<AvatarForm>(() =>
    initial ? avatarToForm(initial) : (template ?? emptyAvatarForm()),
  );
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [serverErrors, setServerErrors] = useState<Partial<Record<AvatarFormField, string>>>({});
  const [notice, setNotice] = useState("");
  const [history, setHistory] = useState<AvatarHistoryEntry[]>([]);
  const alive = useRef(true);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    alive.current = true;
    heading.current?.focus();
    return () => {
      alive.current = false;
    };
  }, []);
  const [workspaces, setWorkspaces] = useState<AvatarWorkspace[]>([]);
  const [wsSearch, setWsSearch] = useState("");
  const [wsFailed, setWsFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api
        .workspaces(controller.signal, wsSearch)
        .then((rows) => {
          if (controller.signal.aborted) return;
          setWorkspaces(rows);
          setWsFailed(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) setWsFailed(true);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [api, wsSearch]);
  const id = avatar?.id ?? "";
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    api
      .read(id, controller.signal)
      .then((detail) => {
        if (!controller.signal.aborted) setHistory(detail.history);
      })
      .catch(() => {
        // History is optional; the editor works without it.
      });
    return () => controller.abort();
  }, [api, id, avatar?.updated_at]);

  const errors = avatarFormErrors(form, mode);
  const shown: Partial<Record<AvatarFormField, string>> = {
    ...(attempted ? errors : {}),
    ...serverErrors,
  };
  const set = (name: AvatarFormField, value: string) => {
    setForm((current) => ({ ...current, [name]: value }));
    setServerErrors((current) => {
      const { [name]: _discarded, ...remaining } = current;
      return remaining;
    });
    setNotice("");
  };

  async function run<T>(work: (signal: AbortSignal) => Promise<T>, after: (value: T) => void) {
    setBusy(true);
    setFailure(null);
    setServerErrors({});
    setNotice("");
    try {
      const value = await work(new AbortController().signal);
      if (alive.current) after(value);
    } catch (error) {
      if (!alive.current) return;
      if (error instanceof AvatarApiError) {
        const fields: Partial<Record<AvatarFormField, string>> = {};
        for (const [name, code] of Object.entries(error.fields)) {
          if (Object.hasOwn(form, name))
            fields[name as AvatarFormField] = avatarFieldErrorMessage(code);
        }
        setServerErrors(fields);
      }
      setFailure(error);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  function save() {
    setAttempted(true);
    if (Object.keys(errors).length) {
      setFailure(new Error("AVATAR_FORM_INVALID"));
      return;
    }
    void run(
      (signal) =>
        mode === "create"
          ? workflow.submit({ kind: "create", body: avatarWriteBody(form, "create") }, signal)
          : workflow.submit(
              { kind: "update", id, body: avatarWriteBody(form, "edit", avatar!.updated_at) },
              signal,
            ),
      (saved) => {
        setAvatar(saved);
        setForm(avatarToForm(saved));
        setAttempted(false);
        setNotice(
          mode === "create"
            ? "Đã tạo avatar ở trạng thái Đang ẩn. Bật avatar sau khi kiểm tra."
            : "Đã lưu thay đổi.",
        );
        onSaved();
      },
    );
  }
  function changeStatus(status: AvatarStatus, reason: string) {
    if (!avatar) return;
    void run(
      (signal) =>
        workflow.submit(
          { kind: "status", id, body: avatarStatusBody(status, avatar.updated_at, reason) },
          signal,
        ),
      (saved) => {
        setAvatar(saved);
        setForm(avatarToForm(saved));
        setNotice("Đã đổi trạng thái.");
        onSaved();
      },
    );
  }
  function reload() {
    if (!id) return;
    void run(
      (signal) => api.read(id, signal),
      (detail) => {
        setAvatar(detail.avatar);
        setForm(avatarToForm(detail.avatar));
        setHistory(detail.history);
        setAttempted(false);
        setNotice("Đã tải lại avatar mới nhất.");
        onSaved();
      },
    );
  }
  const changed = failure instanceof AvatarApiError && failure.code === "AVATAR_CHANGED";
  const describe = (name: AvatarFormField, hint = false) =>
    [shown[name] ? `avatar-${name}-error` : "", hint ? `avatar-${name}-hint` : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  const field = (name: AvatarFormField) => ({
    value: form[name],
    "aria-invalid": shown[name] ? (true as const) : undefined,
    onChange: (event: { target: { value: string } }) => set(name, event.target.value),
    disabled: busy,
  });

  return (
    <section
      className="platform-admin__avatar-editor"
      aria-labelledby="avatar-editor-title"
      aria-busy={busy}
    >
      <h3 id="avatar-editor-title" ref={heading} tabIndex={-1}>
        {mode === "create" ? "Thêm avatar" : `Sửa avatar: ${avatar!.display_name}`}
      </h3>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field
          name="slug"
          label="Mã định danh (slug)"
          error={shown.slug}
          hint={
            mode === "edit"
              ? "Khóa sau khi tạo."
              : "Chữ thường, số, dấu gạch ngang. Không đổi được sau khi tạo."
          }
        >
          <input
            {...field("slug")}
            disabled={busy || mode === "edit"}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={describe("slug", true)}
          />
        </Field>
        <Field
          name="owner_tenant_id"
          label="Cấp riêng cho không gian làm việc"
          error={shown.owner_tenant_id}
          hint={
            mode === "edit"
              ? "Khóa sau khi tạo."
              : wsFailed
                ? "Không tải được danh sách không gian làm việc. Thử gõ lại ô tìm kiếm."
                : "Chọn không gian làm việc để chỉ không gian làm việc đó thấy avatar này. Mặc định: dùng chung cho mọi user."
          }
        >
          <select
            {...field("owner_tenant_id")}
            disabled={busy || mode === "edit"}
            aria-describedby={describe("owner_tenant_id", true)}
          >
            <option value="">Dùng chung cho mọi user</option>
            {form.owner_tenant_id && !workspaces.some((w) => w.id === form.owner_tenant_id) ? (
              <option value={form.owner_tenant_id}>
                Không gian làm việc {form.owner_tenant_id.slice(0, 8)}
              </option>
            ) : null}
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {(w.name ?? "Không gian làm việc chưa đặt tên") +
                  ` · ${w.customers} người dùng · ${w.id.slice(0, 8)}`}
              </option>
            ))}
          </select>
        </Field>
        {mode === "create" ? (
          <Field name="owner_search" label="Tìm không gian làm việc (tên hoặc email chủ)">
            <input
              value={wsSearch}
              onChange={(event) => setWsSearch(event.target.value)}
              maxLength={120}
              autoComplete="off"
              disabled={busy}
            />
          </Field>
        ) : null}
        <Field name="display_name" label="Tên hiển thị" error={shown.display_name}>
          <input
            {...field("display_name")}
            maxLength={120}
            aria-describedby={describe("display_name")}
          />
        </Field>
        <div className="platform-admin__avatar-row">
          <Field name="gender" label="Giới tính" error={shown.gender}>
            <select {...field("gender")}>
              {Object.entries(avatarGenderLabel).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field name="language" label="Ngôn ngữ" error={shown.language}>
            <select {...field("language")}>
              {Object.entries(avatarLanguageLabel).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field name="tier" label="Hạng" error={shown.tier}>
            <select {...field("tier")}>
              {Object.entries(avatarTierLabel).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field name="kind" label="Loại" error={shown.kind}>
          <select {...field("kind")} aria-describedby={describe("kind")}>
            <option value="lemonslice_agent">Agent LemonSlice</option>
            <option value="lemonslice_image">Ảnh LemonSlice</option>
          </select>
        </Field>
        <Field
          name="provider_ref"
          label={
            form.kind === "lemonslice_image"
              ? "Địa chỉ ảnh nguồn (chỉ quản trị viên thấy)"
              : "Mã agent của nhà cung cấp (chỉ quản trị viên thấy)"
          }
          error={shown.provider_ref}
          hint={
            form.kind === "lemonslice_agent"
              ? "Dạng agent_ và 16 ký tự hex. Không hiển thị ở nơi nào khác."
              : undefined
          }
        >
          <input
            {...field("provider_ref")}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={describe("provider_ref", true)}
          />
        </Field>
        <Field
          name="suggested_voice_id"
          label="Giọng gợi ý (không bắt buộc)"
          error={shown.suggested_voice_id}
          hint="Giọng chưa được xác minh với máy TTS. Hãy nghe thử trong Studio trước khi bật."
        >
          <input
            {...field("suggested_voice_id")}
            maxLength={128}
            autoComplete="off"
            aria-describedby={describe("suggested_voice_id", true)}
          />
        </Field>
        <Field name="sample_line" label="Câu mẫu" error={shown.sample_line}>
          <textarea
            {...field("sample_line")}
            rows={3}
            maxLength={1000}
            aria-describedby={describe("sample_line")}
          />
        </Field>
        <Field
          name="thumbnail_url"
          label="Ảnh đại diện (đường dẫn https)"
          error={shown.thumbnail_url}
          hint="Bắt buộc trước khi bật avatar."
        >
          <input
            {...field("thumbnail_url")}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={describe("thumbnail_url", true)}
          />
        </Field>
        <div
          className="platform-admin__avatar-preview"
          role="group"
          aria-label="Xem trước ảnh đại diện"
        >
          <AvatarThumbnail
            url={form.thumbnail_url.trim() || null}
            name={form.display_name || "Avatar"}
            size={72}
          />
        </div>
        <div className="platform-admin__avatar-row">
          <Field
            name="min_plan_code"
            label="Gói tối thiểu (mã gói)"
            error={shown.min_plan_code}
            hint="Để trống nếu áp dụng mọi gói. Máy chủ kiểm tra mã gói."
          >
            <input
              {...field("min_plan_code")}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={describe("min_plan_code", true)}
            />
          </Field>
          <Field name="sort_order" label="Thứ tự (0–9999)" error={shown.sort_order}>
            <input
              {...field("sort_order")}
              inputMode="numeric"
              aria-describedby={describe("sort_order")}
            />
          </Field>
        </div>
        <Field name="reason" label="Lý do thay đổi (3–64 ký tự)" error={shown.reason}>
          <input
            {...field("reason")}
            maxLength={64}
            autoComplete="off"
            aria-describedby={describe("reason")}
          />
        </Field>
        <div className="platform-admin__avatar-actions">
          <button type="submit" className="platform-admin__primary" disabled={busy}>
            {busy ? "Đang lưu…" : mode === "create" ? "Tạo avatar" : "Lưu thay đổi"}
          </button>
          <button type="button" className="platform-admin__ghost" onClick={onClose} disabled={busy}>
            Đóng
          </button>
          {avatar ? (
            <button
              type="button"
              className="platform-admin__ghost"
              disabled={busy}
              onClick={() => onDuplicate(avatar)}
            >
              Nhân bản
            </button>
          ) : null}
        </div>
      </form>
      <div role="status" aria-live="polite" aria-atomic="true">
        {notice}
      </div>
      {failure ? (
        <div role="alert" className="platform-admin__avatar-error">
          <p>{avatarErrorMessage(failure)}</p>
          {changed ? (
            <button
              type="button"
              className="platform-admin__ghost"
              onClick={reload}
              disabled={busy}
            >
              Tải lại avatar
            </button>
          ) : null}
        </div>
      ) : null}
      {avatar ? <AvatarStatusPanel avatar={avatar} busy={busy} onConfirm={changeStatus} /> : null}
      {history.length ? (
        <section aria-labelledby="avatar-history-title">
          <h4 id="avatar-history-title">Lịch sử gần đây</h4>
          <ul className="platform-admin__avatar-history">
            {history.slice(0, 20).map((h, i) => (
              <li key={`${h.created_at}-${i}`}>
                {new Date(h.created_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} ·{" "}
                {actionLabel[h.action]} · {h.operator} · {h.reason}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
