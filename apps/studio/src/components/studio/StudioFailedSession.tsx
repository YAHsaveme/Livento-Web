import { FolderOpen, Plus, ShieldAlert } from "lucide-react";

// A failed session is final: the API refuses to start it again (409 INVALID_TRANSITION), so the only
// way forward is a new session. This panel always offers that, instead of a locked preparation flow.
export function StudioFailedSession({
  title,
  reasonMessage,
  error,
  canOperate,
  busy,
  onCreateNew,
  onProjects,
}: {
  title: string;
  reasonMessage: string | null;
  error?: string;
  canOperate: boolean;
  busy: boolean;
  onCreateNew: () => void;
  onProjects: () => void;
}) {
  return (
    <section className="studio-failed-session" role="alert" aria-labelledby="studio-failed-title">
      <ShieldAlert size={28} aria-hidden="true" />
      <div>
        <h2 id="studio-failed-title">Phiên “{title}” chưa chuẩn bị được</h2>
        <p>
          {reasonMessage ??
            "Hệ thống gặp lỗi khi chuẩn bị hoặc tạo kịch bản nên phiên này đã dừng. Phiên đã dừng không mở lại được."}
        </p>
        <p>
          Hãy tạo phiên mới để thử lại. Người dẫn AI được giữ lại; bạn cần chọn lại sản phẩm và soạn
          lại kịch bản cho phiên mới (kịch bản của phiên lỗi không tự chuyển sang).
        </p>
        {error && <p className="studio-failed-error">{error}</p>}
        <div className="studio-failed-actions">
          <button
            type="button"
            className="studio-primary-button"
            onClick={onCreateNew}
            disabled={!canOperate || busy}
          >
            <Plus size={16} aria-hidden="true" /> Tạo phiên mới
          </button>
          <button type="button" className="studio-secondary-button" onClick={onProjects}>
            <FolderOpen size={16} aria-hidden="true" /> Danh sách phiên
          </button>
        </div>
        {!canOperate && <small>Bạn đang ở chế độ quan sát nên chưa thể tạo phiên mới.</small>}
      </div>
    </section>
  );
}
