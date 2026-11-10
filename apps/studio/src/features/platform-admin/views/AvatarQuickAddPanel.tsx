import { useEffect, useRef, useState } from "react";
import {
  AvatarApiError,
  avatarAgentPattern,
  avatarErrorMessage,
  avatarGenderLabel,
  avatarOutcomeUncertain,
  avatarStatusBody,
  avatarWriteBody,
  type Avatar,
} from "../avatarContracts";
import type { AvatarApi, AvatarWorkspace } from "../avatarApi";
import { quickAvatarForm, quickAvatarName, type LemonSliceAgent } from "../avatarQuickAdd";
import type { createAvatarWorkflow } from "../avatarWorkflow";
import { AvatarThumbnail } from "../components/AvatarThumbnail";

type Workflow = ReturnType<typeof createAvatarWorkflow>;
const workspaceLabel = (w: AvatarWorkspace) =>
  `${w.name ?? "Không gian làm việc chưa đặt tên"} · ${w.customers} người dùng · ${w.id.slice(0, 8)}`;

// Pick a workspace, paste a LemonSlice agent id, check the preview, one button creates AND activates the private avatar.
export function AvatarQuickAddPanel({
  api,
  workflow,
  onSaved,
  onClose,
}: {
  api: AvatarApi;
  workflow: Workflow;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [workspaces, setWorkspaces] = useState<AvatarWorkspace[]>([]);
  const [search, setSearch] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [agent, setAgent] = useState<LemonSliceAgent | null>(null);
  const [name, setName] = useState("");
  const [gender, setGender] = useState<"male" | "female">("female");
  const [existing, setExisting] = useState<Avatar | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<Avatar | null>(null); // created, activation not confirmed yet
  const [duplicate, setDuplicate] = useState(false);
  const alive = useRef(true);
  const controller = useRef<AbortController | null>(null);
  // One controller per user action; closing the panel aborts whatever is still in flight.
  const nextSignal = () => {
    controller.current?.abort();
    controller.current = new AbortController();
    return controller.current.signal;
  };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api
        .workspaces(controller.signal, search)
        .then((rows) => {
          if (!controller.signal.aborted) setWorkspaces(rows);
        })
        .catch(() => {
          // The list is optional help; the form still shows what it has.
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [api, search]);

  const workspace = workspaces.find((w) => w.id === workspaceId) ?? null;
  const agentValid = avatarAgentPattern.test(agentId.trim());
  const reset = () => {
    setAgent(null);
    setExisting(null);
    setPending(null);
    setDuplicate(false);
    setNotice("");
    setFailure(null);
  };

  async function lookup() {
    if (!agentValid || !workspaceId) return;
    setBusy(true);
    reset();
    try {
      const signal = nextSignal();
      const id = agentId.trim();
      const [found, all] = await Promise.all([
        api.lookupAgent(id, signal),
        api.list(signal, "all"),
      ]);
      if (!alive.current) return;
      setAgent(found);
      setName(quickAvatarName(found.name, workspace?.name ?? null, workspaceId));
      setExisting(
        all.find((a) => a.provider_ref === id && (a.owner_tenant_id ?? "") === workspaceId) ?? null,
      );
    } catch (error) {
      if (alive.current) setFailure(error);
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  // The same status operation is submitted again on retry, so an unknown outcome reuses its Idempotency-Key and never writes twice.
  async function activate(created: Avatar, signal: AbortSignal) {
    try {
      await workflow.submit(
        {
          kind: "status",
          id: created.id,
          body: avatarStatusBody("active", created.updated_at, "Bật avatar riêng"),
        },
        signal,
      );
      if (!alive.current) return;
      setPending(null);
      setAgent(null);
      setAgentId("");
      setNotice(`Đã tạo và bật avatar “${created.display_name}” cho không gian làm việc đã chọn.`);
    } catch (error) {
      if (!alive.current) return;
      setPending(created);
      setFailure(error);
      setNotice(
        avatarOutcomeUncertain(error)
          ? `Đã tạo avatar “${created.display_name}”. Chưa biết bước bật đã xong chưa: bấm “Thử bật lại” (không tạo trùng).`
          : `Đã tạo avatar “${created.display_name}” nhưng chưa bật được. Bấm “Thử bật lại” hoặc mở avatar trong danh sách.`,
      );
    } finally {
      onSaved();
    }
  }

  async function create() {
    if (!agent || existing || pending || !name.trim()) return;
    setBusy(true);
    setFailure(null);
    setDuplicate(false);
    setNotice("");
    try {
      const signal = nextSignal();
      const body = avatarWriteBody(
        quickAvatarForm({ agent, displayName: name, gender, workspaceId }),
        "create",
      );
      const created = await workflow.submit({ kind: "create", body }, signal);
      onSaved();
      if (alive.current) setPending(created);
      await activate(created, signal);
    } catch (error) {
      if (!alive.current) return;
      // The slug is made only from workspace + agent, so a slug clash means this agent was already given to this workspace.
      if (
        error instanceof AvatarApiError &&
        (error.code === "AVATAR_SLUG_TAKEN" || error.fields.slug === "AVATAR_SLUG_TAKEN")
      )
        setDuplicate(true);
      else setFailure(error);
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  async function retryActivate() {
    if (!pending) return;
    setBusy(true);
    setFailure(null);
    try {
      await activate(pending, nextSignal());
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  return (
    <section
      className="platform-admin__avatar-editor"
      aria-labelledby="avatar-quick-title"
      aria-busy={busy}
    >
      <h3 id="avatar-quick-title">Cấp avatar riêng nhanh</h3>
      <p>
        Chọn không gian làm việc, dán mã agent LemonSlice. Tên và ảnh tự lấy từ LemonSlice; avatar
        được bật ngay.
      </p>
      <div className="platform-admin__avatar-field">
        <label>
          Tìm không gian làm việc (tên hoặc email chủ)
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            maxLength={120}
            autoComplete="off"
            disabled={busy}
          />
        </label>
      </div>
      <div className="platform-admin__avatar-field">
        <label>
          Không gian làm việc nhận avatar
          <select
            value={workspaceId}
            onChange={(event) => {
              setWorkspaceId(event.target.value);
              reset();
            }}
            disabled={busy}
          >
            <option value="">Chọn không gian làm việc…</option>
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {workspaceLabel(w)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="platform-admin__avatar-field">
        <label>
          Mã agent LemonSlice
          <input
            value={agentId}
            onChange={(event) => {
              setAgentId(event.target.value);
              reset();
            }}
            placeholder="agent_0123456789abcdef"
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
            aria-invalid={agentId.trim() && !agentValid ? true : undefined}
          />
        </label>
        {agentId.trim() && !agentValid ? (
          <small className="platform-admin__avatar-error">
            Mã agent có dạng agent_ và 16 ký tự hex (0-9, a-f).
          </small>
        ) : null}
      </div>
      <div className="platform-admin__avatar-actions">
        <button
          type="button"
          className="platform-admin__ghost"
          onClick={() => void lookup()}
          disabled={busy || !agentValid || !workspaceId}
        >
          {busy && !agent ? "Đang tra cứu…" : "Lấy thông tin từ LemonSlice"}
        </button>
        <button type="button" className="platform-admin__ghost" onClick={onClose} disabled={busy}>
          Đóng
        </button>
      </div>
      {agent ? (
        <div role="group" aria-label="Xem trước avatar">
          <AvatarThumbnail
            url={agent.image_host_allowed ? agent.image_url : null}
            name={name || "Avatar"}
            size={96}
          />
          {!agent.image_host_allowed ? (
            <p role="alert" className="platform-admin__avatar-error">
              Ảnh của agent này nằm ngoài danh sách địa chỉ ảnh được phép nên chưa dùng được. Dùng
              nút “Thêm avatar” để nhập ảnh khác.
            </p>
          ) : null}
          {existing ? (
            <p role="alert" className="platform-admin__avatar-error">
              Agent này đã được cấp cho không gian làm việc này (avatar “{existing.display_name}”).
              Không tạo trùng.
            </p>
          ) : null}
          <div className="platform-admin__avatar-field">
            <label>
              Tên hiển thị
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                disabled={busy}
              />
            </label>
            <small>
              Tự đặt theo tên trên LemonSlice; nếu tên chung chung thì dùng “Avatar” + tên không
              gian làm việc. Sửa được.
            </small>
          </div>
          <div className="platform-admin__avatar-field">
            <label>
              Giới tính
              <select
                value={gender}
                onChange={(event) => setGender(event.target.value as "male" | "female")}
                disabled={busy}
              >
                {Object.entries(avatarGenderLabel).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {duplicate ? (
            <p role="alert" className="platform-admin__avatar-error">
              Agent này đã được cấp cho không gian làm việc này trước đó (kể cả khi chưa thấy trong
              danh sách). Không tạo trùng.
            </p>
          ) : null}
          <div className="platform-admin__avatar-actions">
            {pending ? (
              <button
                type="button"
                className="platform-admin__primary"
                onClick={() => void retryActivate()}
                disabled={busy}
              >
                {busy ? "Đang bật…" : "Thử bật lại"}
              </button>
            ) : (
              <button
                type="button"
                className="platform-admin__primary"
                onClick={() => void create()}
                disabled={
                  busy || !!existing || duplicate || !agent.image_host_allowed || !name.trim()
                }
              >
                {busy ? "Đang tạo…" : "Tạo và bật avatar"}
              </button>
            )}
          </div>
        </div>
      ) : null}
      <div role="status" aria-live="polite" aria-atomic="true">
        {notice}
      </div>
      {failure ? (
        <div role="alert" className="platform-admin__avatar-error">
          <p>{avatarErrorMessage(failure)}</p>
        </div>
      ) : null}
    </section>
  );
}
