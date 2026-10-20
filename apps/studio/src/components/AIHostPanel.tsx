import {
  Archive,
  BadgeCheck,
  Bot,
  Cpu,
  FileText,
  Lock,
  Save,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import aiHostAsset from "../../assets/livento-ai-host.svg";
import { useRef, useState, type KeyboardEvent } from "react";
import { configStatusLabel } from "../labels";
import type { AIHost, AIHostConfig, AvatarCatalogItem } from "../types";
import {
  avatarPinForCreate,
  hostActiveConfig,
  lockedReasonText,
  nextAvatarIndex,
  pendingConfig,
} from "../features/avatar-picker/logic";
import { ActionButton, ListRow, Panel, StatusPill } from "./common";

export function AIHostPanel({
  hosts,
  configs,
  activeHost,
  activeConfig,
  avatarCatalog,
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
  avatarCatalog: AvatarCatalogItem[];
  volume: number;
  backgroundMusic: boolean;
  busyAction: string | null;
  onVolume: (value: number) => void;
  onBackgroundMusic: (value: boolean) => void;
  onCreateHost: (name: string, description: string) => void;
  onCreateConfig: (avatarCatalogID?: string, base?: AIHostConfig) => Promise<boolean>;
  onActivateConfig: (config?: AIHostConfig) => void;
}) {
  const [hostName, setHostName] = useState("");
  const [hostDescription, setHostDescription] = useState("");
  const [pickedAvatarID, setPickedAvatarID] = useState<string | null>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  // The live avatar is the host's active version, not whichever version the open stream points at.
  const liveConfig = hostActiveConfig(configs, activeHost.id, activeConfig);
  const newerConfig = pendingConfig(configs, activeHost.id, liveConfig);
  const currentAvatarID = liveConfig.avatar_catalog_id ?? "";
  const pickedAvatar = avatarCatalog.find((item) => item.id === pickedAvatarID);
  const shownAvatarID = pickedAvatarID ?? currentAvatarID;
  const tabStop = Math.max(
    0,
    avatarCatalog.findIndex((item) => item.id === shownAvatarID && item.eligible),
  );

  function moveSelection(event: KeyboardEvent, index: number) {
    const target = nextAvatarIndex(avatarCatalog, index, event.key);
    if (target === null) return;
    event.preventDefault();
    setPickedAvatarID(avatarCatalog[target].id);
    cardRefs.current[target]?.focus();
  }

  async function createConfig() {
    const created = await onCreateConfig(
      avatarPinForCreate(pickedAvatar, currentAvatarID),
      liveConfig,
    );
    // Keep the pick when the server refused it, so the user can correct or retry.
    if (created) setPickedAvatarID(null);
  }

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

      {avatarCatalog.length > 0 && (
        <Panel title="Chọn nhân vật AI" icon={UserRound}>
          <div className="avatar-picker" role="radiogroup" aria-label="Nhân vật AI có sẵn">
            {avatarCatalog.map((item, index) => {
              const selected = shownAvatarID === item.id;
              return (
                <button
                  key={item.id}
                  ref={(node) => {
                    cardRefs.current[index] = node;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-disabled={!item.eligible}
                  aria-describedby={item.eligible ? undefined : `avatar-lock-${item.id}`}
                  tabIndex={index === tabStop ? 0 : -1}
                  className={`avatar-card${selected ? " is-selected" : ""}${item.eligible ? "" : " is-locked"}`}
                  onClick={() => {
                    if (item.eligible) setPickedAvatarID(item.id);
                  }}
                  onKeyDown={(event) => moveSelection(event, index)}
                >
                  {item.thumbnail_url ? (
                    <img src={item.thumbnail_url} alt="" loading="lazy" />
                  ) : (
                    <span className="avatar-card__placeholder" aria-hidden="true">
                      <UserRound size={32} />
                    </span>
                  )}
                  <strong>{item.display_name}</strong>
                  <span className="avatar-card__meta">
                    {item.gender === "female" ? "Nữ" : item.gender === "male" ? "Nam" : item.gender}
                    {item.suggested_voice_id ? ` · Giọng ${item.suggested_voice_id}` : ""}
                  </span>
                  <q>{item.sample_line}</q>
                  {!item.eligible && (
                    <span className="avatar-card__lock" id={`avatar-lock-${item.id}`}>
                      <Lock size={14} aria-hidden="true" />{" "}
                      {lockedReasonText[item.locked_reason ?? ""] ?? "Cần nâng cấp gói"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="policy-copy">
            Chọn nhân vật, bấm “Tạo cấu hình”, rồi “Kích hoạt phiên bản mới”. Giọng nói gợi ý của
            nhân vật được gán sẵn. Phiên trực tiếp đã tạo vẫn giữ cấu hình cũ; phiên tạo sau sẽ dùng
            phiên bản đang kích hoạt.
          </p>
        </Panel>
      )}

      <Panel title="Hình ảnh và giọng nói" icon={SlidersHorizontal}>
        <div className="control-grid">
          <label>
            Độ phân giải
            <select value={liveConfig.media_profile.resolution} disabled>
              <option>1080p</option>
              <option>720p</option>
              <option>4k</option>
            </select>
          </label>
          <label>
            Nhà cung cấp giọng
            <input value={liveConfig.media_profile.voice_provider} readOnly />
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
            onClick={() => void createConfig()}
          />
          <ActionButton
            icon={BadgeCheck}
            label={newerConfig ? `Kích hoạt phiên bản ${newerConfig.version}` : "Kích hoạt"}
            busy={busyAction === "ai-config-active"}
            onClick={() => onActivateConfig(newerConfig)}
            variant="secondary"
          />
        </div>
      </Panel>

      <Panel title="Chính sách lời dẫn" icon={FileText}>
        <p className="policy-copy">{liveConfig.prompt_config.system_prompt}</p>
        <div className="tag-row">
          {liveConfig.prompt_config.banned_keywords?.map((keyword) => (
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
