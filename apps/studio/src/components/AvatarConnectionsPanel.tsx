import { KeyRound } from "lucide-react";
import { Fragment, useState, type FormEvent } from "react";
import { api } from "../api";
import {
  TERMS_TEXT,
  availableProviders,
  avatarBody,
  avatarFormErrors,
  byokAvatarFlag,
  defaultParams,
  describeParams,
  emptyAvatarForm,
  emptyConnectionForm,
  patchParamsBody,
  prepareCreate,
  providerOf,
  relinkChoices,
  secretLabel,
  usableConnections,
  type AvatarForm,
  type ConnectionForm,
  type FormErrors,
} from "../features/avatar-connections/adapter";
import {
  PLAN_REQUIRED_TEXT,
  avatarErrorMessage,
  checkText,
  providerHelp,
  reasonText,
  statusText,
} from "../features/avatar-connections/messages";
import type {
  AvatarConnection,
  AvatarGender,
  AvatarProvider,
  ByokAvatar,
  PatchAvatarBody,
} from "../features/avatar-connections/types";
import { useAvatarConnections } from "../features/avatar-connections/useAvatarConnections";
import { workspaceCapabilities } from "./workspace/workspaceCapabilities";
import { Panel } from "./common";
import { usePaged } from "./common/Pager";

const ON = byokAvatarFlag();

const GENDER_LABEL: Record<AvatarGender, string> = {
  female: "Nữ",
  male: "Nam",
  neutral: "Trung tính",
};

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("vi-VN") : "Chưa kiểm tra";

type Props = { tenantID: string; role: string | undefined };

// Settings > "Kết nối avatar riêng": the shop's own avatar-provider accounts and the private
// avatars that use them. Flag off: renders nothing and calls nothing. The API key is typed into a
// password input, cleared from state the moment the form is submitted, sent once in the POST body
// and never rendered, stored or logged.
export function AvatarConnectionsPanel(props: Props) {
  return ON ? <Inner key={props.tenantID} {...props} /> : null;
}

function Inner({ tenantID, role }: Props) {
  const caps = workspaceCapabilities(role);
  const canRead = caps.has("avatarConnection.read");
  const canWrite = caps.has("avatarConnection.write");
  const { view, reload } = useAvatarConnections({ enabled: ON, tenantID, canRead });
  const [form, setForm] = useState<ConnectionForm>(emptyConnectionForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [avatarForm, setAvatarForm] = useState<AvatarForm>(emptyAvatarForm);
  const [avatarErrors, setAvatarErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "good" | "danger"; text: string } | null>(null);
  const [checks, setChecks] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState("");
  const [relink, setRelink] = useState<Record<string, string>>({});

  if (!canRead) return null; // roles the API refuses (member, viewer, ...) see nothing
  const allowed = view.data?.list.byok_allowed === true;

  async function run(work: () => Promise<string | void>) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const text = await work();
      if (text) setMessage({ tone: "good", text });
      reload();
    } catch (error) {
      setMessage({ tone: "danger", text: avatarErrorMessage(error) });
      // The plan lapsed since the list was read: refresh byok_allowed so the forms turn into the upsell.
      if ((error as { code?: string } | null)?.code === "AVATAR_PLAN_REQUIRED") reload();
    } finally {
      setBusy(false);
      setConfirm("");
    }
  }

  function submitConnection(event: FormEvent) {
    event.preventDefault();
    if (busy || !canWrite || view.status !== "ready" || !view.data) return;
    const prepared = prepareCreate(form, view.data.list.providers);
    if (!prepared.ok) return setErrors(prepared.errors);
    setErrors({});
    setForm(prepared.rest); // the key is gone from state before the request leaves
    void run(async () => {
      await api.createAvatarConnection(tenantID, prepared.body);
      setForm(emptyConnectionForm());
      return "Đã thêm kết nối. Hãy bấm Kiểm tra để xác nhận khóa dùng được.";
    });
  }

  function submitAvatar(event: FormEvent) {
    event.preventDefault();
    if (busy || !canWrite || view.status !== "ready" || !view.data) return;
    const found = avatarFormErrors(
      avatarForm,
      view.data.list.connections,
      view.data.list.providers,
    );
    setAvatarErrors(found);
    if (Object.keys(found).length) return;
    const conn = view.data.list.connections.find((c) => c.id === avatarForm.connectionID);
    const spec = providerOf(view.data.list.providers, conn?.provider);
    void run(async () => {
      await api.createByokAvatar(tenantID, avatarBody(avatarForm, spec));
      setAvatarForm(emptyAvatarForm());
      return "Đã thêm avatar riêng.";
    });
  }

  const check = (c: AvatarConnection) =>
    run(async () => {
      const r = await api.checkAvatarConnection(tenantID, c.id);
      setChecks((v) => ({ ...v, [c.id]: checkText(r.code) }));
    });

  const removeConnection = (c: AvatarConnection) =>
    run(async () => {
      const r = await api.deleteAvatarConnection(tenantID, c.id);
      return r.affected_avatars > 0
        ? `Đã xóa kết nối. ${r.affected_avatars} avatar dùng kết nối này đã bị ẩn.`
        : "Đã xóa kết nối.";
    });

  const retireAvatar = (a: ByokAvatar) =>
    run(async () => {
      await api.deleteByokAvatar(tenantID, a.id);
      return "Đã xóa avatar riêng.";
    });

  const relinkAvatar = (a: ByokAvatar, connectionID: string) =>
    run(async () => {
      await api.patchByokAvatar(tenantID, a.id, { connection_id: connectionID });
      return "Đã gắn lại kết nối cho avatar.";
    });

  const patchParams = (a: ByokAvatar, body: PatchAvatarBody) =>
    run(async () => {
      await api.patchByokAvatar(tenantID, a.id, body);
      return "Đã cập nhật tham số avatar.";
    });

  return (
    <Panel title="Kết nối avatar riêng" icon={KeyRound}>
      <div className="avatar-connections">
        <p>
          Dùng tài khoản avatar của chính bạn ở nhà cung cấp được hỗ trợ để chi phí avatar tính vào
          tài khoản đó. Khóa chỉ nhập một lần và không hiển thị lại.
        </p>
        {view.status === "loading" && <p role="status">Đang tải kết nối avatar…</p>}
        {view.status === "disabled" && <p role="status">Tính năng avatar riêng chưa được bật.</p>}
        {view.status === "forbidden" && (
          <p role="alert">Bạn không có quyền xem kết nối avatar riêng.</p>
        )}
        {view.status === "unavailable" && (
          <div role="alert">
            <p>Chưa tải được kết nối avatar. Hãy thử lại.</p>
            <button type="button" className="action-button secondary" onClick={reload}>
              Thử lại
            </button>
          </div>
        )}
        {message && <p role={message.tone === "danger" ? "alert" : "status"}>{message.text}</p>}
        {view.status === "ready" && view.data && (
          <>
            {!canWrite && (
              <p role="status">
                Bạn chỉ có quyền xem. Chủ sở hữu hoặc quản trị viên mới thêm, kiểm tra và xóa được.
              </p>
            )}
            <ConnectionList
              connections={view.data.list.connections}
              providers={view.data.list.providers}
              max={view.data.list.max_connections}
              canWrite={canWrite}
              canCheck={canWrite && allowed}
              busy={busy}
              checks={checks}
              confirm={confirm}
              setConfirm={setConfirm}
              onCheck={check}
              onDelete={removeConnection}
            />
            {canWrite && !allowed && (
              <p role="status" className="avatar-connections__upsell">
                {PLAN_REQUIRED_TEXT} <a href="/#bang-gia">Xem các gói</a>
              </p>
            )}
            {canWrite && allowed && (
              <AddConnectionForm
                form={form}
                setForm={setForm}
                errors={errors}
                providers={view.data.list.providers}
                full={view.data.list.connections.length >= view.data.list.max_connections}
                busy={busy}
                onSubmit={submitConnection}
              />
            )}
            <AvatarSection
              avatars={view.data.avatars}
              connections={view.data.list.connections}
              providers={view.data.list.providers}
              canWrite={canWrite}
              canEdit={canWrite && allowed}
              busy={busy}
              confirm={confirm}
              setConfirm={setConfirm}
              relink={relink}
              setRelink={setRelink}
              onRetire={retireAvatar}
              onRelink={relinkAvatar}
              onPatchParams={patchParams}
              form={avatarForm}
              setForm={setAvatarForm}
              errors={avatarErrors}
              onSubmit={submitAvatar}
            />
          </>
        )}
      </div>
    </Panel>
  );
}

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? (
    <span id={id} className="avatar-connections__error" role="alert">
      {text}
    </span>
  ) : null;
}

// Extra avatar inputs built from the provider's avatar_params: options -> select, otherwise a
// text input; the server pattern is mirrored by paramErrors on submit.
function ParamFields(props: {
  spec: AvatarProvider;
  values: Record<string, string>;
  setValues: (v: Record<string, string>) => void;
  errors: FormErrors;
  prefix: string;
}) {
  const { spec, values, setValues, errors, prefix } = props;
  return (
    <>
      {spec.avatar_params.map((p) => {
        const id = `${prefix}-${p.key}-error`;
        const err = errors[`param.${p.key}`];
        const set = (v: string) => setValues({ ...values, [p.key]: v });
        return (
          <Fragment key={p.key}>
            {p.options ? (
              <label>
                {p.label}
                <select
                  value={values[p.key] ?? ""}
                  required={p.required}
                  aria-invalid={Boolean(err)}
                  aria-describedby={id}
                  onChange={(e) => set(e.target.value)}
                >
                  {!p.required && <option value="">Không chọn</option>}
                  {p.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label>
                {p.label}
                <input
                  type="text"
                  autoComplete="off"
                  maxLength={64}
                  required={p.required}
                  value={values[p.key] ?? ""}
                  aria-invalid={Boolean(err)}
                  aria-describedby={id}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
            )}
            <FieldError id={id} text={err} />
          </Fragment>
        );
      })}
    </>
  );
}

// Edit an existing avatar's params: shows the current values, PATCH replaces the whole object.
function EditParams(props: {
  avatar: ByokAvatar;
  spec: AvatarProvider;
  busy: boolean;
  onSave: (a: ByokAvatar, body: PatchAvatarBody) => void;
}) {
  const { avatar, spec } = props;
  const [values, setValues] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(spec.avatar_params.map((p) => [p.key, ""])),
    ...avatar.avatar_params,
  }));
  const [errors, setErrors] = useState<FormErrors>({});
  function save(event: FormEvent) {
    event.preventDefault();
    const r = patchParamsBody(spec, values);
    if (!r.ok) return setErrors(r.errors);
    setErrors({});
    props.onSave(avatar, r.body);
  }
  return (
    <details>
      <summary>Sửa tham số avatar</summary>
      <form className="avatar-connections__form" onSubmit={save} noValidate>
        <fieldset className="form-grid" disabled={props.busy}>
          <ParamFields
            spec={spec}
            values={values}
            setValues={setValues}
            errors={errors}
            prefix={`ac-edit-${avatar.id}`}
          />
          <button type="submit" className="action-button secondary">
            Lưu tham số
          </button>
        </fieldset>
      </form>
    </details>
  );
}

function ConnectionList(props: {
  connections: AvatarConnection[];
  providers: AvatarProvider[];
  max: number;
  canWrite: boolean;
  canCheck: boolean;
  busy: boolean;
  checks: Record<string, string>;
  confirm: string;
  setConfirm: (id: string) => void;
  onCheck: (c: AvatarConnection) => void;
  onDelete: (c: AvatarConnection) => void;
}) {
  const { connections, providers, canWrite, busy, confirm, setConfirm } = props;
  const paged = usePaged(connections, 10);
  return (
    <section aria-labelledby="ac-list-title">
      <h3 id="ac-list-title">
        Kết nối đã thêm ({connections.length}/{props.max})
      </h3>
      {connections.length === 0 && <p>Chưa có kết nối nào.</p>}
      <ul className="avatar-connections__list">
        {paged.rows.map((c) => (
          <li key={c.id}>
            <p>
              <strong>{c.label}</strong>{" "}
              <span className={`avatar-connections__badge is-${c.status}`}>
                {statusText(c.status)}
              </span>
            </p>
            <p>
              {providerOf(providers, c.provider)?.name ?? c.provider} · Khóa{" "}
              <code aria-label={`kết thúc bằng ${c.secret_hint}`}>••••{c.secret_hint}</code>
            </p>
            <p>Kiểm tra lần cuối: {when(c.last_checked_at)}</p>
            {props.checks[c.id] && <p role="status">{props.checks[c.id]}</p>}
            {canWrite && confirm !== c.id && (
              <div className="avatar-connections__actions">
                {props.canCheck && (
                  <button
                    type="button"
                    className="action-button secondary"
                    disabled={busy}
                    onClick={() => props.onCheck(c)}
                  >
                    Kiểm tra
                  </button>
                )}
                <button
                  type="button"
                  className="action-button secondary"
                  disabled={busy}
                  onClick={() => setConfirm(c.id)}
                >
                  Xóa
                </button>
              </div>
            )}
            {canWrite && confirm === c.id && (
              <div
                className="avatar-connections__actions"
                role="group"
                aria-label="Xác nhận xóa kết nối"
              >
                <p>Xóa kết nối này? Khóa sẽ bị xóa và các avatar dùng nó sẽ bị ẩn.</p>
                <button
                  type="button"
                  className="action-button primary"
                  disabled={busy}
                  onClick={() => props.onDelete(c)}
                >
                  Xóa kết nối
                </button>
                <button
                  type="button"
                  className="action-button secondary"
                  onClick={() => setConfirm("")}
                >
                  Giữ lại
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {paged.pager}
    </section>
  );
}

function AddConnectionForm(props: {
  form: ConnectionForm;
  setForm: (f: ConnectionForm) => void;
  errors: FormErrors;
  providers: AvatarProvider[];
  full: boolean;
  busy: boolean;
  onSubmit: (e: FormEvent) => void;
}) {
  const { form, setForm, errors } = props;
  const offered = availableProviders(props.providers);
  const chosen = offered.find((p) => p.provider === form.provider);
  return (
    <form className="avatar-connections__form" onSubmit={props.onSubmit} noValidate>
      <h3>Thêm kết nối</h3>
      {props.full && <p role="status">Đã đủ số kết nối tối đa. Hãy xóa một kết nối cũ trước.</p>}
      <fieldset className="form-grid" disabled={props.busy || props.full}>
        <label>
          Nhà cung cấp
          <select
            value={form.provider}
            aria-invalid={Boolean(errors.provider)}
            aria-describedby="ac-provider-error"
            onChange={(e) =>
              setForm({ ...form, provider: e.target.value as ConnectionForm["provider"] })
            }
          >
            <option value="">Chọn nhà cung cấp</option>
            {offered.map((p) => (
              <option key={p.provider} value={p.provider}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <FieldError id="ac-provider-error" text={errors.provider} />
        {chosen && <p>{providerHelp(chosen)}</p>}
        {chosen?.help_url.startsWith("https://") && (
          <p>
            <a href={chosen.help_url} target="_blank" rel="noopener noreferrer">
              Cách lấy khóa của {chosen.name}
            </a>
          </p>
        )}
        <label>
          Tên gọi nhớ
          <input
            type="text"
            maxLength={60}
            autoComplete="off"
            value={form.label}
            aria-invalid={Boolean(errors.label)}
            aria-describedby="ac-label-error"
            onChange={(e) => setForm({ ...form, label: e.target.value })}
          />
        </label>
        <FieldError id="ac-label-error" text={errors.label} />
        <label>
          {secretLabel(chosen)} (chỉ nhập một lần)
          <input
            type="password"
            autoComplete="new-password"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={256}
            data-lpignore="true"
            data-1p-ignore="true"
            value={form.apiKey}
            aria-invalid={Boolean(errors.apiKey)}
            aria-describedby="ac-key-error"
            onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
          />
        </label>
        <FieldError id="ac-key-error" text={errors.apiKey} />
        <label className="avatar-connections__terms">
          <input
            type="checkbox"
            checked={form.accepted}
            aria-describedby="ac-terms-error"
            onChange={(e) => setForm({ ...form, accepted: e.target.checked })}
          />
          <span>{TERMS_TEXT}</span>
        </label>
        <FieldError id="ac-terms-error" text={errors.accepted} />
        <button type="submit" className="action-button primary" disabled={props.busy || props.full}>
          {props.busy ? "Đang lưu…" : "Thêm kết nối"}
        </button>
      </fieldset>
    </form>
  );
}

function AvatarSection(props: {
  avatars: ByokAvatar[];
  connections: AvatarConnection[];
  providers: AvatarProvider[];
  canWrite: boolean;
  canEdit: boolean; // create/edit/relink need a paid plan; delete does not
  busy: boolean;
  confirm: string;
  setConfirm: (id: string) => void;
  relink: Record<string, string>;
  setRelink: (v: Record<string, string>) => void;
  onRetire: (a: ByokAvatar) => void;
  onRelink: (a: ByokAvatar, connectionID: string) => void;
  onPatchParams: (a: ByokAvatar, body: PatchAvatarBody) => void;
  form: AvatarForm;
  setForm: (f: AvatarForm) => void;
  errors: FormErrors;
  onSubmit: (e: FormEvent) => void;
}) {
  const { form, setForm, errors, canWrite, canEdit, busy, confirm, setConfirm } = props;
  const usable = usableConnections(props.connections);
  const picked = usable.find((c) => c.id === form.connectionID);
  const spec = providerOf(props.providers, picked?.provider);
  const nameOf = (a: ByokAvatar) => providerOf(props.providers, a.provider)?.name ?? a.provider;
  const pagedAvatars = usePaged(props.avatars, 10);
  return (
    <section aria-labelledby="ac-avatars-title">
      <h3 id="ac-avatars-title">Avatar riêng của không gian làm việc</h3>
      {props.avatars.length === 0 && <p>Chưa có avatar riêng nào.</p>}
      <ul className="avatar-connections__list">
        {pagedAvatars.rows.map((a) => {
          const choices = relinkChoices(a, props.connections);
          const selected = props.relink[a.id] ?? choices[0]?.id ?? "";
          return (
            <li key={a.id}>
              <p>
                <strong>{a.display_name}</strong>{" "}
                <span
                  className={`avatar-connections__badge ${a.available ? "is-valid" : "is-invalid"}`}
                >
                  {a.available
                    ? "Sẵn sàng"
                    : `Không dùng được: ${reasonText(a.unavailable_reason)}`}
                </span>
              </p>
              <p>
                {nameOf(a)} · {GENDER_LABEL[a.gender]} ·{" "}
                {providerOf(props.providers, a.provider)?.avatar_id_label ?? "Mã avatar"}:{" "}
                <code>{a.avatar_id}</code>
              </p>
              {Object.keys(a.avatar_params).length > 0 && (
                <p>{describeParams(providerOf(props.providers, a.provider), a.avatar_params)}</p>
              )}
              {canEdit &&
                (providerOf(props.providers, a.provider)?.avatar_params.length ?? 0) > 0 && (
                  <EditParams
                    key={JSON.stringify(a.avatar_params)}
                    avatar={a}
                    spec={providerOf(props.providers, a.provider)!}
                    busy={busy}
                    onSave={props.onPatchParams}
                  />
                )}
              {canEdit &&
                !a.available &&
                (a.unavailable_reason === "connection_deleted" ||
                  a.unavailable_reason === "connection_invalid") &&
                choices.length > 0 && (
                  <div className="avatar-connections__actions">
                    <label>
                      Kết nối khác
                      <select
                        value={selected}
                        onChange={(e) =>
                          props.setRelink({ ...props.relink, [a.id]: e.target.value })
                        }
                      >
                        {choices.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="action-button secondary"
                      disabled={busy || !selected}
                      onClick={() => props.onRelink(a, selected)}
                    >
                      Gắn lại
                    </button>
                  </div>
                )}
              {canWrite && confirm !== a.id && (
                <button
                  type="button"
                  className="action-button secondary"
                  disabled={busy}
                  onClick={() => setConfirm(a.id)}
                >
                  Xóa avatar
                </button>
              )}
              {canWrite && confirm === a.id && (
                <div
                  className="avatar-connections__actions"
                  role="group"
                  aria-label="Xác nhận xóa avatar"
                >
                  <p>Xóa avatar này khỏi danh sách chọn?</p>
                  <button
                    type="button"
                    className="action-button primary"
                    disabled={busy}
                    onClick={() => props.onRetire(a)}
                  >
                    Xóa avatar
                  </button>
                  <button
                    type="button"
                    className="action-button secondary"
                    onClick={() => setConfirm("")}
                  >
                    Giữ lại
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {pagedAvatars.pager}
      {canEdit && (
        <form className="avatar-connections__form" onSubmit={props.onSubmit} noValidate>
          <h3>Thêm avatar riêng</h3>
          {usable.length === 0 && <p>Hãy thêm một kết nối còn dùng được trước.</p>}
          <fieldset className="form-grid" disabled={busy || usable.length === 0}>
            <label>
              Kết nối
              <select
                value={form.connectionID}
                aria-invalid={Boolean(errors.connectionID)}
                aria-describedby="ac-conn-error"
                onChange={(e) => {
                  const next = usable.find((c) => c.id === e.target.value);
                  // new provider = new extra inputs, pre-filled with the server defaults
                  setForm({
                    ...form,
                    connectionID: e.target.value,
                    params: defaultParams(providerOf(props.providers, next?.provider)),
                  });
                }}
              >
                <option value="">Chọn kết nối</option>
                {usable.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} ({providerOf(props.providers, c.provider)?.name ?? c.provider})
                  </option>
                ))}
              </select>
            </label>
            <FieldError id="ac-conn-error" text={errors.connectionID} />
            <label>
              {spec?.avatar_id_label ?? "Mã avatar"}
              <input
                type="text"
                autoComplete="off"
                maxLength={128}
                value={form.avatarID}
                aria-invalid={Boolean(errors.avatarID)}
                aria-describedby="ac-id-error"
                onChange={(e) => setForm({ ...form, avatarID: e.target.value })}
              />
            </label>
            <FieldError id="ac-id-error" text={errors.avatarID} />
            {spec && <p>{providerHelp(spec)}</p>}
            {spec && (
              <ParamFields
                spec={spec}
                values={form.params}
                setValues={(params) => setForm({ ...form, params })}
                errors={errors}
                prefix="ac-new"
              />
            )}
            <label>
              Tên hiển thị
              <input
                type="text"
                autoComplete="off"
                maxLength={120}
                value={form.displayName}
                aria-invalid={Boolean(errors.displayName)}
                aria-describedby="ac-name-error"
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              />
            </label>
            <FieldError id="ac-name-error" text={errors.displayName} />
            <label>
              Giới tính
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as AvatarGender })}
              >
                {(Object.keys(GENDER_LABEL) as AvatarGender[]).map((g) => (
                  <option key={g} value={g}>
                    {GENDER_LABEL[g]}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="action-button primary" disabled={busy}>
              Thêm avatar
            </button>
          </fieldset>
        </form>
      )}
    </section>
  );
}
