import type { ReactNode } from "react";
import { Activity, FileText, Radio, Router, ShieldCheck, Wand2 } from "lucide-react";
import { configStatusLabel } from "../labels";
import type {
  AIHost,
  AIHostConfig,
  ActivityEvent,
  ConnectionMode,
  LiveMetric,
  StreamSession,
} from "../types";
import { ActivityFeed } from "./ActivityFeed";
import { LivePreview } from "./LivePreview";
import { ActionButton, MetricTile, Panel, StatusPill } from "./common";

export function CommandCenter({
  tenantID,
  metrics,
  selectedStream,
  activeHost,
  activeConfig,
  readiness,
  viewerCount,
  activity,
  busyAction,
  scriptText,
  onScriptChange,
  onCreateStream,
  onMediaJob,
  onRoutePlatform,
  onEvaluate,
  rescueControls,
  entitlementExhausted = false,
  merchantOutcomes = false,
}: {
  tenantID?: string;
  metrics: LiveMetric[];
  selectedStream: StreamSession;
  activeHost: AIHost;
  activeConfig: AIHostConfig;
  readiness: number;
  viewerCount: number | null;
  activity: ActivityEvent[];
  connection: ConnectionMode;
  busyAction: string | null;
  scriptText: string;
  onScriptChange: (value: string) => void;
  onCreateStream: () => void;
  onMediaJob: () => void;
  onRoutePlatform: () => void;
  onEvaluate: () => void;
  // P0-FB-016: rescue controls for a P0 execution, rendered by the caller.
  rescueControls?: ReactNode;
  // P0-FB-018: true only when the API session record says entitlement_exhausted.
  entitlementExhausted?: boolean;
  // P0-FB-021 (default off): the stop reason is a decision, not proof that cleanup or the
  // business row finished.
  merchantOutcomes?: boolean;
}) {
  return (
    <div className="command-layout">
      <section className="hero-console">
        <div className="command-hero-copy">
          <div className="eyebrow">
            <Activity size={15} /> Bảng điều phối
          </div>
          <h2>Điều hành phiên bán hàng AI tại một nơi.</h2>
          <p>
            Theo dõi người dẫn AI, kênh phát, bình luận và nội dung đã duyệt trên cùng một màn hình
            để đội ngũ phối hợp nhanh và an toàn.
          </p>
          <div className="command-actions">
            <ActionButton
              icon={Radio}
              label="Quản lý phiên live"
              busy={busyAction === "stream-create"}
              onClick={onCreateStream}
            />
            <ActionButton
              icon={Wand2}
              label="Tạo hình ảnh hoặc video"
              busy={busyAction === "media-job"}
              onClick={onMediaJob}
            />
            <ActionButton
              icon={Router}
              label="Xử lý bình luận"
              busy={busyAction === "platform-route"}
              onClick={onRoutePlatform}
            />
            <ActionButton
              icon={ShieldCheck}
              label="Kiểm tra nội dung"
              busy={busyAction === "moderation-evaluate"}
              onClick={onEvaluate}
            />
          </div>
        </div>
        <LivePreview
          stream={selectedStream}
          host={activeHost}
          readiness={readiness}
          viewerCount={viewerCount}
        />
      </section>

      {rescueControls}

      {entitlementExhausted && (
        <div className="permission-notice" role="status">
          {merchantOutcomes ? (
            <>
              <StatusPill label="Quyết định dừng" tone="danger" /> Hệ thống ghi nhận lý do dừng: hết
              phút live. Kết quả kết thúc, đồng bộ trạng thái phiên và dọn dẹp xem ở mục điều khiển
              cứu hộ.
            </>
          ) : (
            <>
              <StatusPill label="Đã dừng" tone="danger" /> Phiên live đã dừng vì hết phút live.
              Thông tin này lấy từ bản ghi của hệ thống.
            </>
          )}
          {tenantID && (
            <a href={`/?workspace=${encodeURIComponent(tenantID)}#nap-them-credit`}>
              Mua thêm phút
            </a>
          )}
        </div>
      )}

      <div className="metric-grid">
        {metrics.map((metric) => (
          <MetricTile key={metric.label} metric={metric} />
        ))}
      </div>

      <section className="split-area">
        <Panel
          title="Nội dung người dẫn AI"
          icon={FileText}
          action={<StatusPill label={configStatusLabel(activeConfig.status)} tone="info" />}
        >
          <textarea
            className="script-input"
            value={scriptText}
            onChange={(event) => onScriptChange(event.target.value)}
          />
          <div className="inline-controls">
            <span>{scriptText.trim().split(/\s+/).filter(Boolean).length} từ</span>
            <span>{activeConfig.media_profile.resolution}</span>
            <span>Phong cách đã chọn</span>
          </div>
        </Panel>
        <ActivityFeed events={activity} />
      </section>
    </div>
  );
}
