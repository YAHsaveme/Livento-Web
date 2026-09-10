import { CheckCircle2, Clock3, MonitorPlay, Pause, Play, Radio, StopCircle } from "lucide-react";
import { streamStatusLabel } from "../labels";
import type { StatusEvent, StreamSession } from "../types";
import { useState } from "react";
import { ActionButton, Panel, StatusPill } from "./common";

export function StreamPanel({
  streams,
  selectedStream,
  streamEvents,
  readiness,
  busyAction,
  onSelect,
  onTransition,
  onCreateStream,
  onEnsureRoom,
}: {
  streams: StreamSession[];
  selectedStream: StreamSession;
  streamEvents: StatusEvent[];
  readiness: number;
  busyAction: string | null;
  onSelect: (id: string) => void;
  onTransition: (action: string, reason: string) => void;
  onCreateStream: (title: string, platform: string, platformAccountID: string) => void;
  onEnsureRoom: () => void;
}) {
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState("tiktok");
  const [platformAccountID, setPlatformAccountID] = useState("");

  function createStream() {
    if (title.trim().length < 2 || platformAccountID.trim().length < 2) return;
    onCreateStream(title.trim(), platform, platformAccountID.trim());
  }

  return (
    <div className="stream-layout">
      <Panel title="Vòng đời phiên trực tiếp" icon={Radio}>
        <div className="form-grid">
          <label>
            Tiêu đề phiên
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={180}
              placeholder="Tên chiến dịch livestream"
            />
          </label>
          <label>
            Nền tảng
            <select value={platform} onChange={(event) => setPlatform(event.target.value)}>
              <option value="tiktok">TikTok</option>
              <option value="facebook">Facebook</option>
              <option value="youtube">YouTube</option>
              <option value="shopee">Shopee</option>
              <option value="lazada">Lazada</option>
            </select>
          </label>
          <label>
            Tài khoản phát đã kết nối
            <input
              value={platformAccountID}
              onChange={(event) => setPlatformAccountID(event.target.value)}
              maxLength={180}
              placeholder="Chọn hoặc nhập tài khoản đã kết nối"
            />
          </label>
        </div>
        <div className="button-row">
          <ActionButton
            icon={Radio}
            label="Tạo phiên"
            busy={busyAction === "stream-create"}
            onClick={createStream}
            compact
          />
        </div>
        <div className="session-picker">
          {streams.map((stream) => (
            <button
              key={stream.id}
              className={stream.id === selectedStream.id ? "session-chip active" : "session-chip"}
              onClick={() => onSelect(stream.id)}
              type="button"
            >
              <span>{stream.title}</span>
              <StatusPill
                label={streamStatusLabel(stream.status)}
                tone={stream.status === "live" ? "good" : "info"}
              />
            </button>
          ))}
        </div>
        <div className="timeline-bar">
          <span style={{ width: `${readiness}%` }} />
        </div>
        <div className="button-row wrap">
          <ActionButton
            icon={Play}
            label="Bắt đầu"
            busy={busyAction === "stream-start"}
            onClick={() => onTransition("start", "Điều phối viên yêu cầu bắt đầu chuẩn bị")}
            compact
          />
          <ActionButton
            icon={CheckCircle2}
            label="Sẵn sàng"
            busy={busyAction === "stream-ready"}
            onClick={() => onTransition("ready", "Phòng trực tiếp và tài sản đã sẵn sàng")}
            compact
          />
          <ActionButton
            icon={Radio}
            label="Phát trực tiếp"
            busy={busyAction === "stream-go-live"}
            onClick={() => onTransition("go-live", "Điều phối viên duyệt phát trực tiếp")}
            compact
          />
          <ActionButton
            icon={Pause}
            label="Tạm dừng"
            busy={busyAction === "stream-pause"}
            onClick={() => onTransition("pause", "Điều phối viên tạm dừng phiên trực tiếp")}
            compact
            variant="secondary"
          />
          <ActionButton
            icon={StopCircle}
            label="Dừng"
            busy={busyAction === "stream-stop"}
            onClick={() => onTransition("stop", "Điều phối viên yêu cầu dừng phiên trực tiếp")}
            compact
            variant="danger"
          />
        </div>
      </Panel>

      <Panel title="Phòng phát trực tiếp" icon={MonitorPlay}>
        <div className="livekit-grid">
          <StatusPill label={`Phiên: ${selectedStream.title}`} tone="info" />
          <StatusPill label={`Nền tảng: ${selectedStream.platform}`} tone="info" />
          <StatusPill
            label={`Trạng thái: ${streamStatusLabel(selectedStream.status)}`}
            tone={selectedStream.status === "live" ? "good" : "warn"}
          />
        </div>
        <ActionButton
          icon={MonitorPlay}
          label="Chuẩn bị phòng phát"
          busy={busyAction === "livekit-room"}
          onClick={onEnsureRoom}
        />
      </Panel>

      <Panel title="Lịch sử phiên" icon={Clock3}>
        <div className="event-stack">
          {streamEvents.map((event) => (
            <div key={event.id} className="event-row">
              <span>{streamStatusLabel(event.to_status)}</span>
              <small>{event.reason}</small>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
