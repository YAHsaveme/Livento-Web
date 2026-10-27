import { useMemo, useRef, useState } from "react";
import {
  avatarGenderLabel,
  avatarLanguageLabel,
  avatarStatusLabel,
  avatarTierLabel,
  avatarDuplicateForm,
  type Avatar,
  type AvatarForm,
} from "../avatarContracts";
import { realAvatarApi } from "../avatarApi";
import { createMockAvatarApi } from "../avatarMock";
import { createAvatarWorkflow } from "../avatarWorkflow";
import { AvatarThumbnail } from "../components/AvatarThumbnail";
import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";
import { hasPlatformClaim, platformSession } from "../session";
import { useAdminQuery } from "../useAdminQuery";
import { FaultCard, OptionalDataCard } from "../../../studio/StudioFaults";
import { AvatarEditorPanel } from "./AvatarEditorPanel";
import { AvatarQuickAddPanel } from "./AvatarQuickAddPanel";

const filters = [
  ["open", "Đang dùng và đang ẩn"],
  ["active", "Đang dùng"],
  ["hidden", "Đang ẩn"],
  ["retired", "Đã gỡ"],
  ["all", "Tất cả"],
] as const;
type Filter = (typeof filters)[number][0];
type Panel =
  | { kind: "new"; template?: AvatarForm; nonce: number }
  | { kind: "quick"; nonce: number }
  | { kind: "edit"; avatar: Avatar }
  | null;

export function AvatarsView({ token, mock }: { token: string; mock: boolean }) {
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState<Filter>("open");
  const [panel, setPanel] = useState<Panel>(null);
  const panelTrigger = useRef<HTMLButtonElement | null>(null);
  const api = useMemo(() => (mock ? createMockAvatarApi() : realAvatarApi(token)), [mock, token]);
  const workflow = useMemo(
    () =>
      createAvatarWorkflow(api, () => {
        if (!mock && (platformSession.read() !== token || !hasPlatformClaim(token)))
          throw new Error("AVATAR_SESSION_CHANGED");
      }),
    [api, mock, token],
  );
  const state = useAdminQuery({
    token,
    key: `avatars|${mock}|${filter}|${reload}`,
    load: (signal) => api.list(signal, filter === "open" ? "" : filter),
  });
  const refresh = () => setReload((n) => n + 1);
  const rows =
    state.kind === "ready"
      ? [...state.data].sort((a, b) => a.sort_order - b.sort_order || a.slug.localeCompare(b.slug))
      : [];
  const panelKey = panel
    ? panel.kind === "edit"
      ? panel.avatar.id
      : `${panel.kind}-${panel.nonce}`
    : "";
  const closePanel = () => {
    setPanel(null);
    requestAnimationFrame(() => panelTrigger.current?.focus());
  };

  return (
    <section aria-labelledby="admin-avatars-title" className="platform-admin__avatars">
      <h2 id="admin-avatars-title">Avatar</h2>
      <p>
        Danh mục Người dẫn AI khách có thể chọn. Avatar mới luôn ở trạng thái Đang ẩn. Không có xóa
        cứng: chỉ ẩn hoặc gỡ.
      </p>
      {mock ? (
        <p role="note">Bản xem trước: dữ liệu mẫu trong bộ nhớ, không gửi gì tới máy chủ.</p>
      ) : null}
      {state.kind === "idle" || state.kind === "loading" ? (
        <AdminState kind="loading" />
      ) : state.kind === "forbidden" ? (
        <FaultCard title="Không có quyền" body="Bạn không có quyền quản lý avatar." />
      ) : state.kind === "disabled" ? (
        <FaultCard
          title="Chưa bật quản lý avatar"
          body="Chức năng này chưa được bật trên máy chủ."
        />
      ) : state.kind === "unavailable" ? (
        <OptionalDataCard label="danh sách avatar" onRetry={refresh} />
      ) : (
        <>
          <div className="platform-admin__avatar-toolbar">
            <label>
              Hiển thị
              <select value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
                {filters.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="platform-admin__ghost" onClick={refresh}>
              Tải lại danh sách
            </button>
            <button
              type="button"
              className="platform-admin__primary"
              onClick={(event) => {
                panelTrigger.current = event.currentTarget;
                setPanel({ kind: "quick", nonce: Date.now() });
              }}
            >
              Cấp avatar riêng nhanh
            </button>
            <button
              type="button"
              className="platform-admin__ghost"
              onClick={(event) => {
                panelTrigger.current = event.currentTarget;
                setPanel({ kind: "new", nonce: Date.now() });
              }}
            >
              Thêm avatar
            </button>
          </div>
          {rows.length === 0 ? (
            <p role="status" className="platform-admin__avatar-empty">
              {(state.kind === "ready" ? state.data.length : 0) === 0
                ? "Chưa có avatar nào. Bấm “Thêm avatar” để tạo avatar đầu tiên."
                : "Không có avatar nào khớp bộ lọc này."}
            </p>
          ) : (
            <DataTable
              caption="Danh sách avatar"
              label="Bảng avatar"
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                {
                  key: "thumb",
                  label: "Ảnh",
                  render: (row) => (
                    <AvatarThumbnail url={row.thumbnail_url} name={row.display_name} />
                  ),
                },
                {
                  key: "name",
                  label: "Tên",
                  render: (row) => (
                    <span className="platform-admin__wrap-text">
                      <strong>{row.display_name}</strong>
                      <br />
                      <small>{row.slug}</small>
                      {row.owner_tenant_id ? (
                        <>
                          <br />
                          <small className="platform-admin__avatar-badge">
                            Riêng · {row.owner_tenant_id.slice(0, 8)}
                          </small>
                        </>
                      ) : null}
                    </span>
                  ),
                },
                {
                  key: "status",
                  label: "Trạng thái",
                  render: (row) => (
                    <span
                      className={`platform-admin__avatar-badge platform-admin__avatar-badge--${row.status}`}
                    >
                      {avatarStatusLabel[row.status]}
                    </span>
                  ),
                },
                { key: "tier", label: "Hạng", render: (row) => avatarTierLabel[row.tier] },
                {
                  key: "gender",
                  label: "Giới tính",
                  render: (row) => avatarGenderLabel[row.gender],
                },
                {
                  key: "language",
                  label: "Ngôn ngữ",
                  render: (row) => avatarLanguageLabel[row.language],
                },
                {
                  key: "plan",
                  label: "Gói tối thiểu",
                  render: (row) => row.min_plan_code ?? "Mọi gói",
                },
                { key: "order", label: "Thứ tự", render: (row) => row.sort_order },
                {
                  key: "action",
                  label: "Thao tác",
                  render: (row) => (
                    <button
                      type="button"
                      className="platform-admin__ghost"
                      aria-label={`Sửa ${row.display_name}`}
                      onClick={(event) => {
                        panelTrigger.current = event.currentTarget;
                        setPanel({ kind: "edit", avatar: row });
                      }}
                    >
                      Sửa
                    </button>
                  ),
                },
              ]}
            />
          )}
        </>
      )}
      {panel?.kind === "quick" ? (
        <AvatarQuickAddPanel
          key={panelKey}
          api={api}
          workflow={workflow}
          onSaved={refresh}
          onClose={closePanel}
        />
      ) : panel ? (
        <AvatarEditorPanel
          key={panelKey}
          api={api}
          workflow={workflow}
          initial={panel.kind === "edit" ? panel.avatar : null}
          template={panel.kind === "new" ? panel.template : undefined}
          onSaved={refresh}
          onClose={closePanel}
          onDuplicate={(source) =>
            setPanel({
              kind: "new",
              nonce: Date.now(),
              template: avatarDuplicateForm(source),
            })
          }
        />
      ) : null}
    </section>
  );
}
