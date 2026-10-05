import { Eye } from "lucide-react";
import { platformLabel, streamStatusLabel } from "../labels";
import aiHostAsset from "../../assets/livento-ai-host.svg";
import type { AIHost, StreamSession } from "../types";

export function LivePreview({
  stream,
  host,
  readiness,
  viewerCount,
}: {
  stream: StreamSession;
  host: AIHost;
  readiness: number;
  // null = unknown (no supported measurement): never rendered as 0.
  viewerCount: number | null;
}) {
  return (
    <div className="phone-preview" aria-label="Bản xem trước livestream trên điện thoại">
      <div className="phone-stage">
        <img src={aiHostAsset} alt="Nhân vật KOL AI LIVENTO đang livestream" />
        <div className="phone-top">
          <span className="live-dot" />
          <span>{stream.status === "live" ? "TRỰC TIẾP" : streamStatusLabel(stream.status)}</span>
        </div>
        <div className="phone-host">
          <span>{host.name}</span>
          <small>
            <Eye size={12} />{" "}
            {viewerCount === null
              ? "Chưa có số liệu người xem"
              : `${new Intl.NumberFormat("vi-VN", {
                  notation: "compact",
                  maximumFractionDigits: 1,
                }).format(viewerCount || 0)} người xem`}
          </small>
        </div>
        <div className="phone-caption">
          <strong>{stream.title}</strong>
          <span>
            Sẵn sàng {readiness}% · {platformLabel(stream.platform)}
          </span>
        </div>
      </div>
    </div>
  );
}
