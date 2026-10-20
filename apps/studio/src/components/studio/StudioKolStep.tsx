import { Bot, Check, Plus, Users } from "lucide-react";
import grahamPortrait from "../../../assets/liveavatar-graham-black-suit.webp";
import type { AIHost, AIHostConfig, AvatarCatalogItem } from "../../types";
import type { AvatarChoices } from "../../features/avatar-picker/logic";
import { AvatarPicker } from "./AvatarPicker";

const maxCastSize = 4;
const demoPortraitByHostID: Record<string, string> = {
  "host-mai-001": grahamPortrait,
};

export function StudioKolStep({
  hosts,
  configs,
  selectedIDs,
  canOperate,
  busy,
  creatingNew,
  avatarCatalog,
  avatarChoices,
  onChange,
  onAvatarChange,
  onContinue,
  onManageHosts,
}: {
  hosts: AIHost[];
  configs: AIHostConfig[];
  selectedIDs: string[];
  canOperate: boolean;
  busy: boolean;
  creatingNew: boolean;
  avatarCatalog: AvatarCatalogItem[];
  /** Effective pick per selected host (explicit pick or the default). */
  avatarChoices: AvatarChoices;
  onChange: (ids: string[]) => void;
  onAvatarChange: (hostID: string, item: AvatarCatalogItem) => void;
  onContinue: () => void;
  onManageHosts: () => void;
}) {
  function toggleHost(hostID: string) {
    const hasConfig = configs.some(
      (config) => config.ai_host_id === hostID && config.status === "active",
    );
    if (!canOperate || !hasConfig) return;
    if (!selectedIDs.includes(hostID) && selectedIDs.length >= maxCastSize) return;
    onChange(
      selectedIDs.includes(hostID)
        ? selectedIDs.filter((id) => id !== hostID)
        : [...selectedIDs, hostID],
    );
  }

  return (
    <section className="studio-step-surface studio-kol-step" aria-labelledby="studio-kol-title">
      <header className="studio-step-heading">
        <span>
          <Users size={16} /> Người dẫn của phiên
        </span>
        <h1 id="studio-kol-title">Chọn KOL AI</h1>
        <p>
          Chọn KOL chính và lưu tối đa ba đồng dẫn cho kịch bản, bố cục hoặc video. Tín hiệu live
          hiện do KOL chính điều khiển.
        </p>
      </header>

      {hosts.length > 0 ? (
        <div className="studio-kol-grid" role="group" aria-label="Danh sách KOL AI">
          {hosts.map((host) => {
            const selected = selectedIDs.includes(host.id);
            const primary = selectedIDs[0] === host.id;
            const hasConfig = configs.some(
              (config) => config.ai_host_id === host.id && config.status === "active",
            );
            const portrait = demoPortraitByHostID[host.id];
            return (
              <button
                type="button"
                className={`studio-kol-card${selected ? " is-selected" : ""}`}
                key={host.id}
                role="checkbox"
                aria-checked={selected}
                onClick={() => toggleHost(host.id)}
                disabled={
                  !canOperate ||
                  busy ||
                  !hasConfig ||
                  (!selected && selectedIDs.length >= maxCastSize)
                }
              >
                <span className="studio-kol-portrait">
                  {portrait ? (
                    <img src={portrait} alt="" />
                  ) : (
                    <span aria-hidden="true">{initials(host.name)}</span>
                  )}
                </span>
                <span className="studio-kol-copy">
                  <span className="studio-kol-name-row">
                    <strong>{host.name}</strong>
                    <span className={`studio-kol-check${selected ? " is-visible" : ""}`}>
                      {selected ? <Check size={16} /> : <Plus size={16} />}
                    </span>
                  </span>
                  <small>{host.description || "KOL AI của doanh nghiệp"}</small>
                  <span className={hasConfig ? "studio-readiness ready" : "studio-readiness"}>
                    {primary
                      ? "KOL chính"
                      : selected
                        ? "Đồng dẫn"
                        : hasConfig
                          ? "Sẵn sàng"
                          : "Cần cấu hình"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="studio-step-empty">
          <Bot size={28} />
          <h2>Chưa có KOL AI</h2>
          <p>Tạo KOL đầu tiên rồi quay lại bước này.</p>
          <button type="button" className="studio-secondary-button" onClick={onManageHosts}>
            Tạo KOL AI
          </button>
        </div>
      )}

      {avatarCatalog.length > 0 &&
        selectedIDs.map((hostID) => {
          const host = hosts.find((item) => item.id === hostID);
          if (!host) return null;
          return (
            <section
              className="studio-avatar-choice"
              key={hostID}
              aria-labelledby={`studio-avatar-title-${hostID}`}
            >
              <h2 id={`studio-avatar-title-${hostID}`}>Nhân vật AI cho {host.name}</h2>
              <p>
                Nhân vật và giọng nói chỉ áp dụng cho phiên này. Mỗi phiên có thể chọn khác nhau.
              </p>
              <AvatarPicker
                idPrefix={`studio-avatar-${hostID}`}
                label={`Nhân vật AI cho ${host.name}`}
                items={avatarCatalog}
                value={avatarChoices[hostID]?.avatar_catalog_id ?? ""}
                disabled={!canOperate || busy}
                onChange={(item) => onAvatarChange(hostID, item)}
              />
            </section>
          );
        })}

      <footer className="studio-step-footer">
        <div className="studio-step-footer-copy">
          <p>
            {selectedIDs.length}/{maxCastSize} KOL đã chọn. KOL đầu tiên sẽ là người dẫn chính; bạn
            có thể thay toàn bộ đội hình khi phiên còn chỉnh sửa được.
          </p>
        </div>
        <button
          type="button"
          className="studio-primary-button"
          onClick={onContinue}
          disabled={!canOperate || selectedIDs.length === 0 || busy}
        >
          {busy ? "Đang lưu..." : creatingNew ? "Tạo phiên và tiếp tục" : "Lưu và tiếp tục"}
        </button>
      </footer>
    </section>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
