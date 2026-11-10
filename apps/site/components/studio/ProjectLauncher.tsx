"use client";

import { routePaths } from "@livento/web-contract";
import {
  ArrowRight,
  Building2,
  Clock3,
  Copy,
  FolderOpen,
  LoaderCircle,
  MonitorPlay,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import projectImage from "../../../studio/assets/livento-ai-broadcast-hero.webp";
import { CspImage } from "../CspImage";
import { ApiError, loadProjectLibrary, type ProjectSummary, type Workspace } from "@/lib/api";
import { legacyStudioHref } from "@/lib/legacy";

const terminalStatuses = new Set(["ended", "canceled", "failed"]);
const statusLabels: Record<string, string> = {
  draft: "Bản nháp",
  scheduled: "Đã lên lịch",
  preparing: "Đang chuẩn bị",
  ready: "Sẵn sàng",
  live: "Đang trực tiếp",
  paused: "Tạm dừng",
  ended: "Đã kết thúc",
  canceled: "Đã hủy",
  failed: "Cần kiểm tra",
};

type LauncherState =
  | { kind: "loading" }
  | { kind: "ready"; workspaces: Workspace[]; projects: ProjectSummary[] }
  | { kind: "error"; message: string; signedOut: boolean };

function projectTimestamp(project: ProjectSummary) {
  return Date.parse(project.updated_at || project.created_at || project.scheduled_start_at) || 0;
}

function projectHref(project: ProjectSummary) {
  return legacyStudioHref({
    ...(terminalStatuses.has(project.status) ? { intent: "duplicate" } : {}),
    project: project.id,
    workspace: project.tenant_id,
  });
}

function projectDate(project: ProjectSummary) {
  const timestamp = project.updated_at || project.created_at || project.scheduled_start_at;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(timestamp));
}

export function ProjectLauncher() {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<LauncherState>({ kind: "loading" });
  const [workspaceID, setWorkspaceID] = useState("");

  useEffect(() => {
    let active = true;
    loadProjectLibrary()
      .then((data) => active && setState({ kind: "ready", ...data }))
      .catch(
        (error: unknown) =>
          active &&
          setState({
            kind: "error",
            message: error instanceof Error ? error.message : "Không thể tải thư viện dự án.",
            signedOut: error instanceof ApiError && error.status === 401,
          }),
      );
    return () => {
      active = false;
    };
  }, [revision]);

  const projects = useMemo(
    () =>
      state.kind !== "ready"
        ? []
        : [...state.projects].sort((left, right) => {
            const liveDelta =
              Number(["live", "paused"].includes(right.status)) -
              Number(["live", "paused"].includes(left.status));
            return liveDelta || projectTimestamp(right) - projectTimestamp(left);
          }),
    [state],
  );
  const workspaceSelectionIsValid =
    state.kind === "ready" && state.workspaces.some((workspace) => workspace.id === workspaceID);
  const resolvedWorkspaceID =
    state.kind === "ready"
      ? (workspaceSelectionIsValid ? workspaceID : "") ||
        projects[0]?.tenant_id ||
        state.workspaces[0]?.id ||
        ""
      : "";
  const activeWorkspace =
    state.kind === "ready"
      ? state.workspaces.find((workspace) => workspace.id === resolvedWorkspaceID)
      : undefined;
  const visibleProjects = projects.filter((project) => project.tenant_id === resolvedWorkspaceID);
  const newProjectHref = legacyStudioHref({
    intent: "new",
    ...(resolvedWorkspaceID ? { workspace: resolvedWorkspaceID } : {}),
  });

  function retry() {
    setState({ kind: "loading" });
    setRevision((value) => value + 1);
  }

  return (
    <section className="next-project-launcher" aria-labelledby="project-launcher-title">
      <div className="launcher-intro">
        <header className="launcher-heading">
          <h1 id="project-launcher-title">Bắt đầu từ dự án của bạn.</h1>
          <p>
            Mở lại phiên đã lưu hoặc tạo phiên mới. LIVENTO chỉ hiển thị đúng phần bạn cần làm tiếp
            theo.
          </p>
        </header>
        <div className="launcher-preview" aria-hidden="true">
          <CspImage
            src={projectImage}
            alt=""
            fill
            loading="eager"
            sizes="(max-width: 860px) 92vw, 440px"
          />
          <span className="launcher-preview-label">
            <MonitorPlay size={16} /> Khung dựng Studio
          </span>
          <div className="launcher-preview-formats">
            <span>9:16</span>
            <span>16:9</span>
            <span>1:1</span>
          </div>
        </div>
      </div>

      <div className="launcher-action-grid">
        <a className="launcher-new-card" href={newProjectHref}>
          <span>
            <Plus size={25} aria-hidden="true" />
          </span>
          <div>
            <strong>Tạo dự án mới</strong>
            <small>Chọn tối đa 4 Người dẫn AI, sau đó dựng nội dung theo từng bước.</small>
          </div>
          <ArrowRight size={20} aria-hidden="true" />
        </a>
        <div className="launcher-promise-card">
          <ShieldCheck size={24} aria-hidden="true" />
          <div>
            <strong>Tự động lưu theo dự án</strong>
            <small>Người dẫn AI, background, video, audio và kịch bản luôn có thể chỉnh lại.</small>
          </div>
        </div>
      </div>

      <div className="project-library-heading">
        <span>
          <FolderOpen size={18} aria-hidden="true" />
          <span>
            <strong>Dự án gần đây</strong>
            {state.kind === "ready" && (
              <small>
                {visibleProjects.length} dự án trong{" "}
                {activeWorkspace?.name || "không gian làm việc này"}
              </small>
            )}
          </span>
        </span>
        {state.kind === "ready" && state.workspaces.length > 1 && (
          <label className="workspace-picker">
            <Building2 size={16} aria-hidden="true" />
            <span>Không gian</span>
            <select
              value={resolvedWorkspaceID}
              onChange={(event) => setWorkspaceID(event.target.value)}
            >
              {state.workspaces.map((workspace) => (
                <option value={workspace.id} key={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {state.kind === "ready" && state.workspaces.length === 1 && (
          <span className="workspace-readout">
            <Building2 size={16} aria-hidden="true" /> {activeWorkspace?.name}
          </span>
        )}
      </div>

      <div className="project-state" aria-live="polite" aria-busy={state.kind === "loading"}>
        {state.kind === "loading" && (
          <div className="launcher-feedback">
            <LoaderCircle className="spin" size={24} aria-hidden="true" />
            <strong>Đang tải thư viện dự án</strong>
            <p>LIVENTO đang xác thực phiên và đồng bộ dữ liệu mới nhất.</p>
          </div>
        )}
        {state.kind === "error" && (
          <div className="launcher-feedback launcher-feedback-error" role="alert">
            <Radio size={24} aria-hidden="true" />
            <strong>
              {state.signedOut ? "Hãy đăng nhập để xem dự án" : "Chưa thể tải thư viện"}
            </strong>
            <p>{state.message}</p>
            {state.signedOut ? (
              <Link
                className="button button-primary"
                href={`${routePaths.login}?returnTo=${encodeURIComponent(routePaths.studio)}`}
              >
                Đăng nhập
              </Link>
            ) : (
              <button className="button button-secondary" type="button" onClick={retry}>
                <RefreshCw size={17} aria-hidden="true" /> Thử lại
              </button>
            )}
          </div>
        )}
        {state.kind === "ready" && visibleProjects.length === 0 && (
          <div className="launcher-feedback launcher-feedback-empty">
            <Plus size={24} aria-hidden="true" />
            <strong>Không gian này chưa có dự án</strong>
            <p>Tạo dự án đầu tiên để chọn Người dẫn AI, thêm media và chuẩn bị khung phát.</p>
            <a className="button button-primary" href={newProjectHref}>
              Tạo dự án đầu tiên
            </a>
          </div>
        )}
        {state.kind === "ready" && visibleProjects.length > 0 && (
          <div className="project-grid">
            {visibleProjects.map((project) => (
              <article className="project-card" key={project.id}>
                <a
                  href={projectHref(project)}
                  aria-label={
                    terminalStatuses.has(project.status)
                      ? `Tạo bản chỉnh sửa từ ${project.title}`
                      : `Mở ${project.title}`
                  }
                >
                  <span className="project-thumb">
                    <CspImage
                      src={projectImage}
                      alt=""
                      fill
                      sizes="(max-width: 680px) 92vw, 300px"
                    />
                    <span>
                      <Video size={16} aria-hidden="true" />
                    </span>
                  </span>
                  <span className="project-card-copy">
                    <span className={`status-badge status-${project.status}`}>
                      {statusLabels[project.status] || "Đang xử lý"}
                    </span>
                    <strong>{project.title}</strong>
                    <small>{project.host_names.join(", ") || "Người dẫn AI đã gắn"}</small>
                    <span className="project-card-date">
                      <Clock3 size={14} aria-hidden="true" /> Cập nhật {projectDate(project)}
                    </span>
                    <span className="project-card-open">
                      {terminalStatuses.has(project.status) ? (
                        <>
                          <Copy size={15} aria-hidden="true" /> Tạo bản chỉnh sửa
                        </>
                      ) : (
                        <>
                          Mở Studio <ArrowRight size={16} aria-hidden="true" />
                        </>
                      )}
                    </span>
                  </span>
                </a>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
