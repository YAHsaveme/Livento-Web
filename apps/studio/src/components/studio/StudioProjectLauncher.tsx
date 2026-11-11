import { Copy, FolderOpen, Plus, Radio, Sparkles, Video } from "lucide-react";
import { useState, type ReactNode } from "react";
import projectThumbnail from "../../../assets/livento-ai-broadcast-hero.webp";
import { streamStatusLabel } from "../../labels";
import type { AIHost, StreamSession } from "../../types";
import { StatusPill } from "../common";
import { historyTime } from "../../features/session-history/model";
import {
  filterSessions,
  isFinished,
  listTime,
  sessionPageName,
  sessionPageSize,
  type PageNames,
  sessionReadLimit,
  sessionTabs,
  type SessionTab,
} from "../../features/session-list/model";
import { avatarCreditMessage } from "../../features/studio-actions/avatarCreditMessage";

export function StudioProjectLauncher({
  streams,
  pageNames,
  hosts,
  busyAction,
  canOperate,
  voiceControl,
  onCreate,
  onOpen,
  onDuplicate,
  onViewResult,
}: {
  streams: StreamSession[];
  pageNames?: PageNames;
  hosts: AIHost[];
  busyAction: string | null;
  canOperate: boolean;
  voiceControl?: ReactNode;
  onCreate: () => void;
  onOpen: (id: string) => void;
  onDuplicate: (id: string) => Promise<string | null>;
  /** Opens the result of a finished session; absent when the results page is not available. */
  onViewResult?: (id: string) => void;
}) {
  const [tab, setTab] = useState<SessionTab>("all");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(sessionPageSize);
  const projects = filterSessions(streams, tab, query);
  const visible = projects.slice(0, shown);

  function openProject(project: StreamSession) {
    if (isFinished(project.status)) onViewResult?.(project.id);
    else onOpen(project.id);
  }

  return (
    <section className="studio-project-launcher" aria-labelledby="studio-project-launcher-title">
      <div className="studio-project-launcher-tools">{voiceControl}</div>
      <header>
        <span>
          <Sparkles size={17} /> Studio LIVENTO
        </span>
        <h1 id="studio-project-launcher-title">Bạn muốn bắt đầu thế nào?</h1>
        <p>
          Mở lại phiên đã lưu để giữ nguyên người dẫn và media, hoặc tạo một phiên hoàn toàn mới.
        </p>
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
          <small>Chọn người dẫn AI trước, LIVENTO tự chuẩn bị phần còn lại.</small>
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
            <small>
              {projects.length}/{streams.length} phiên
            </small>
          </span>
        </div>
        <div className="studio-project-filters">
          <div
            role="tablist"
            aria-label="Lọc phiên"
            onKeyDown={(event) => {
              const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
              if (!step) return;
              event.preventDefault();
              const index = sessionTabs.findIndex((item) => item.id === tab);
              const next = sessionTabs[(index + step + sessionTabs.length) % sessionTabs.length];
              setTab(next.id);
              setShown(sessionPageSize);
              requestAnimationFrame(() =>
                document.getElementById(`session-tab-${next.id}`)?.focus(),
              );
            }}
          >
            {sessionTabs.map((item) => (
              <button
                key={item.id}
                id={`session-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                aria-controls="session-tabpanel"
                tabIndex={tab === item.id ? 0 : -1}
                className={tab === item.id ? "is-active" : undefined}
                onClick={() => {
                  setTab(item.id);
                  setShown(sessionPageSize);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={query}
            aria-label="Tìm theo tên phiên"
            placeholder="Tìm theo tên phiên"
            onChange={(event) => {
              setQuery(event.target.value);
              setShown(sessionPageSize);
            }}
          />
        </div>
      </div>
      <div
        className="studio-project-grid"
        id="session-tabpanel"
        role="tabpanel"
        aria-labelledby={`session-tab-${tab}`}
      >
        {visible.map((project) => {
          const castIDs = project.cast?.map((member) => member.ai_host_id) || [project.ai_host_id];
          const castNames = castIDs
            .map((id) => hosts.find((host) => host.id === id)?.name)
            .filter(Boolean);
          const hasSavedMedia = Boolean(
            project.metadata?.source_project_id || project.metadata?.studio_project_saved_at,
          );
          const time = listTime(project);
          const finished = isFinished(project.status);
          const creditNotice =
            project.status === "failed"
              ? avatarCreditMessage(project.failure_reason, !project.actual_start_at)
              : null;
          return (
            <article className="studio-project-card" key={project.id}>
              <button
                type="button"
                className="studio-project-card-main"
                onClick={() => openProject(project)}
                disabled={Boolean(busyAction) || (finished && !onViewResult)}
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
                  <small className="studio-project-page">
                    {sessionPageName(project, pageNames)}
                  </small>
                  <small>{castNames.join(" · ") || "Người dẫn AI đã gắn"}</small>
                  {time.at && (
                    <small>
                      {time.label} {historyTime(time.at)}
                    </small>
                  )}
                  {finished && onViewResult && <small>Xem kết quả</small>}
                  {creditNotice && <small>{creditNotice}</small>}
                </span>
              </button>
              {finished && (
                <button
                  type="button"
                  className="studio-project-copy-button"
                  onClick={() => void onDuplicate(project.id)}
                  disabled={!canOperate || Boolean(busyAction)}
                >
                  <Copy size={15} /> Tạo phiên tương tự
                </button>
              )}
            </article>
          );
        })}
        {streams.length > 0 && projects.length === 0 && (
          <p className="studio-project-none" role="status">
            Không có phiên nào khớp.
          </p>
        )}
        {streams.length === 0 && (
          <button
            type="button"
            className="studio-project-empty-card"
            onClick={onCreate}
            disabled={!canOperate || Boolean(busyAction)}
          >
            <Plus size={22} />
            <strong>Tạo phiên đầu tiên</strong>
            <small>
              Chọn người dẫn AI, sau đó thêm background, video và kịch bản trong một màn hình.
            </small>
          </button>
        )}
      </div>
      {streams.length >= sessionReadLimit && (
        <p className="studio-project-none" role="status">
          Danh sách rất dài, một số phiên có thể chưa hiển thị.
        </p>
      )}
      {projects.length > shown && (
        <button
          type="button"
          className="studio-secondary-button"
          onClick={() => setShown((count) => count + sessionPageSize)}
        >
          Xem thêm ({projects.length - shown})
        </button>
      )}
    </section>
  );
}
