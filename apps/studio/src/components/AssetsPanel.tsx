import { Archive, Boxes, FileText, RefreshCcw } from "lucide-react";
import { artifactStatusLabel, artifactTypeLabel } from "../labels";
import type { Artifact } from "../types";
import { ActionButton, Panel } from "./common";
import { usePaged } from "./common/Pager";

const attachRoles = [
  "Video chính",
  "Mở đầu",
  "Kết thúc",
  "Nền",
  "Overlay",
  "Showcase sản phẩm",
  "Track âm thanh",
  "Ảnh bìa",
];

export function AssetsPanel({
  artifacts,
  busyAction,
  onReload,
}: {
  artifacts: Artifact[];
  busyAction: string | null;
  onReload: () => void;
}) {
  const paged = usePaged(artifacts, 12);
  return (
    <div className="two-column">
      <Panel
        title="Tạo phẩm AI"
        icon={Boxes}
        action={
          <ActionButton
            icon={RefreshCcw}
            label="Tải lại"
            busy={busyAction === "assets-load"}
            onClick={onReload}
            compact
          />
        }
      >
        <div className="asset-grid">
          {paged.rows.map((artifact) => (
            <div key={artifact.id} className="asset-item">
              {artifact.type === "thumbnail" || artifact.type === "image" ? (
                <img src={artifact.url} alt={artifactTypeLabel(artifact.type)} />
              ) : (
                <FileText size={34} />
              )}
              <strong>{artifactTypeLabel(artifact.type)}</strong>
              <span>{artifactStatusLabel(artifact.status)}</span>
            </div>
          ))}
        </div>
        {paged.pager}
      </Panel>

      <Panel title="Vai trò gắn vào phiên" icon={Archive}>
        <div className="tag-row large">
          {attachRoles.map((role) => (
            <span key={role}>{role}</span>
          ))}
        </div>
      </Panel>
    </div>
  );
}
