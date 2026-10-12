import { Copy, FolderOpen, Plus, Radio, Sparkles, Video } from "lucide-react";
import type { ReactNode } from "react";
import projectThumbnail from "../../../assets/livento-ai-broadcast-hero.webp";
import { streamStatusLabel } from "../../labels";
import type { AIHost, StreamSession } from "../../types";
import { StatusPill } from "../common";
import { avatarCreditMessage } from "../../features/studio-actions/avatarCreditMessage";

const terminalStatuses = new Set(["ended", "canceled", "failed"]);

export function StudioProjectLauncher({
  streams,
  hosts,
  busyAction,
  canOperate,
  voiceControl,
  onCreate,
  onOpen,
  onDuplicate,
}: {
  streams: StreamSession[];
  hosts: AIHost[];
  busyAction: string | null;
  canOperate: boolean;
  voiceControl?: ReactNode;
  onCreate: () => void;
  onOpen: (id: string) => void;
  onDuplicate: (id: string) => Promise<string | null>;
}) {
  const projects = [...streams].sort((left, right) => {
    const liveDelta =
      Number(["live", "paused"].includes(right.status)) -
      Number(["live", "paused"].includes(left.status));
    if (liveDelta) return liveDelta;
    return (
      Date.parse(right.updated_at || right.created_at || right.scheduled_start_at) -
      Date.parse(left.updated_at || left.created_at || left.scheduled_start_at)
    );
  });

  async function openProject(project: StreamSession) {
    if (terminalStatuses.has(project.status)) {
      await onDuplicate(project.id);
      return;
    }
    onOpen(project.id);
  }

  return (
    <section className="studio-project-launcher" aria-labelledby="studio-project-launcher-title">
      <div className="studio-project-launcher-tools">{voiceControl}</div>
      <header>
        <span>
          <Sparkles size={17} /> Studio LIVENTO
        </span>
        <h1 id="studio-project-launcher-title">Bạn muốn bắt đầu thế nào?</h1>
        <p>Mở lại phiên đã lưu để giữ nguyên KOL và media, hoặc tạo một phiên hoàn toàn mới.</p>
      </header>

      <div className="studio-launcher-actions">
        <button
          type="button"
          className="studio-launcher-new"
          onClick={onCreate}
          disabled={!canOperate || Boolean(busyAction)}
        >
          <span>
            <Plus size={24} />
          </span>
          <strong>Phiên mới</strong>
          <small>Chọn KOL AI trước, LIVENTO tự chuẩn bị phần còn lại.</small>
        </button>
        <div className="studio-launcher-promise">
          <Radio size={24} />
          <div>
            <strong>Mọi thay đổi đều được lưu theo phiên</strong>
            <small>Background, video, kịch bản và đội hình luôn có thể chỉnh lại.</small>
          </div>
        </div>
      </div>

      <div className="studio-project-library-heading">
        <div>
          <FolderOpen size={18} />
          <span>
            <strong>Phiên của bạn</strong>
            <small>{projects.length} phiên đã lưu</small>
          </span>
        </div>
      </div>
      <div className="studio-project-grid">
        {projects.map((project) => {
          const castIDs = project.cast?.map((member) => member.ai_host_id) || [project.ai_host_id];
          const castNames = castIDs
            .map((id) => hosts.find((host) => host.id === id)?.name)
            .filter(Boolean);
          const hasSavedMedia = Boolean(
            project.metadata?.source_project_id || project.metadata?.studio_project_saved_at,
          );
          const creditNotice =
            project.status === "failed" ? avatarCreditMessage(project.failure_reason) : null;
          return (
            <article className="studio-project-card" key={project.id}>
              <button
                type="button"
                className="studio-project-card-main"
                onClick={() => void openProject(project)}
                disabled={
                  Boolean(busyAction) || (terminalStatuses.has(project.status) && !canOperate)
                }
              >
                <span className="studio-project-thumb" aria-hidden="true">
                  <img src={projectThumbnail} alt="" />
                  <span>
                    <Video size={17} />
                  </span>
                </span>
                <span className="studio-project-copy">
                  <span>
                    <StatusPill
                      label={streamStatusLabel(project.status)}
                      tone={["live", "ready"].includes(project.status) ? "good" : "info"}
                    />
                    {hasSavedMedia && <small>Đã lưu</small>}
                  </span>
                  <strong>{project.title}</strong>
                  <small>{castNames.join(" · ") || "KOL AI đã gắn"}</small>
                  {creditNotice && <small>{creditNotice}</small>}
                </span>
              </button>
              {terminalStatuses.has(project.status) && (
                <button
                  type="button"
                  className="studio-project-copy-button"
                  onClick={() => void onDuplicate(project.id)}
                  disabled={!canOperate || Boolean(busyAction)}
                >
                  <Copy size={15} /> Tạo bản chỉnh sửa
                </button>
              )}
            </article>
          );
        })}
        {projects.length === 0 && (
          <button
            type="button"
            className="studio-project-empty-card"
            onClick={onCreate}
            disabled={!canOperate || Boolean(busyAction)}
          >
            <Plus size={22} />
            <strong>Tạo phiên đầu tiên</strong>
            <small>
              Chọn KOL AI, sau đó thêm background, video và kịch bản trong một màn hình.
            </small>
          </button>
        )}
      </div>
    </section>
  );
}
