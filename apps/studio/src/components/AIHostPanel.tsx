import { Archive, BadgeCheck, Bot, Cpu, FileText, Save, SlidersHorizontal } from "lucide-react";
import aiHostAsset from "../../assets/livento-ai-host.svg";
import { useState } from "react";
import { configStatusLabel } from "../labels";
import type { AIHost, AIHostConfig } from "../types";
import { ActionButton, ListRow, Panel, StatusPill } from "./common";

export function AIHostPanel({
  hosts,
  configs,
  activeHost,
  activeConfig,
  volume,
  backgroundMusic,
  busyAction,
  onVolume,
  onBackgroundMusic,
  onCreateHost,
  onCreateConfig,
  onActivateConfig,
}: {
  hosts: AIHost[];
  configs: AIHostConfig[];
  activeHost: AIHost;
  activeConfig: AIHostConfig;
  volume: number;
  backgroundMusic: boolean;
  busyAction: string | null;
  onVolume: (value: number) => void;
  onBackgroundMusic: (value: boolean) => void;
  onCreateHost: (name: string, description: string) => void;
  onCreateConfig: () => void;
  onActivateConfig: () => void;
}) {
  const [hostName, setHostName] = useState("");
  const [hostDescription, setHostDescription] = useState("");

  function createHost() {
    if (hostName.trim().length < 2) return;
    onCreateHost(hostName.trim(), hostDescription.trim());
    setHostName("");
    setHostDescription("");
  }

  return (
    <div className="ai-host-layout">
      <Panel title="Hồ sơ KOL AI" icon={Bot}>
        <div className="form-grid">
          <label>
            Tên nhân vật
            <input
              value={hostName}
              onChange={(event) => setHostName(event.target.value)}
              maxLength={120}
              placeholder="Tên KOL AI"
            />
          </label>
          <label>
            Mô tả
            <input
              value={hostDescription}
              onChange={(event) => setHostDescription(event.target.value)}
              maxLength={500}
              placeholder="Vai trò và lĩnh vực"
            />
          </label>
        </div>
        <div className="button-row">
          <ActionButton
            icon={Bot}
            label="Tạo KOL AI"
            busy={busyAction === "ai-host-create"}
            onClick={createHost}
            compact
          />
        </div>
        <div className="host-profile">
          <img src={aiHostAsset} alt="Bản xem trước nhân vật AI LIVENTO" />
          <div>
            <h3>{activeHost.name}</h3>
            <p>{activeHost.description}</p>
            <StatusPill label={`${hosts.length} KOL AI`} tone="info" />
          </div>
        </div>
      </Panel>

      <Panel title="Hình ảnh và giọng nói" icon={SlidersHorizontal}>
        <div className="control-grid">
          <label>
            Độ phân giải
            <select value={activeConfig.media_profile.resolution} disabled>
              <option>1080p</option>
              <option>720p</option>
              <option>4k</option>
            </select>
          </label>
          <label>
            Nhà cung cấp giọng
            <input value={activeConfig.media_profile.voice_provider} readOnly />
          </label>
          <label className="range-field">
            Âm lượng {volume}
            <input
              type="range"
              min="0"
              max="100"
              value={volume}
              onChange={(event) => onVolume(Number(event.target.value))}
            />
          </label>
          <label className="toggle-line">
            Nhạc nền
            <input
              type="checkbox"
              checked={backgroundMusic}
              onChange={(event) => onBackgroundMusic(event.target.checked)}
            />
          </label>
        </div>
        <div className="button-row">
          <ActionButton
            icon={Save}
            label="Tạo cấu hình"
            busy={busyAction === "ai-config-create"}
            onClick={onCreateConfig}
          />
          <ActionButton
            icon={BadgeCheck}
            label="Kích hoạt"
            busy={busyAction === "ai-config-active"}
            onClick={onActivateConfig}
            variant="secondary"
          />
        </div>
      </Panel>

      <Panel title="Chính sách lời dẫn" icon={FileText}>
        <p className="policy-copy">{activeConfig.prompt_config.system_prompt}</p>
        <div className="tag-row">
          {activeConfig.prompt_config.banned_keywords?.map((keyword) => (
            <span key={keyword}>{keyword}</span>
          ))}
        </div>
      </Panel>

      <Panel title="Phiên bản cấu hình" icon={Archive}>
        <div className="list-stack">
          {configs.map((config) => (
            <ListRow
              key={config.id}
              title={`Phiên bản ${config.version}`}
              subtitle={config.media_profile.style_preset}
              meta={configStatusLabel(config.status)}
              icon={Cpu}
            />
          ))}
        </div>
      </Panel>
    </div>
  );
}
