import { Bot, Check, Plus, Users } from "lucide-react";
import grahamPortrait from "../../../assets/liveavatar-graham-black-suit.webp";
import type { AIHost, AIHostConfig, AvatarCatalogItem, TTSVoiceList } from "../../types";
import {
  castHasDistinctAvatars,
  takenByOthers,
  voiceOptions,
  type AvatarChoices,
} from "../../features/avatar-picker/logic";
import { AvatarPicker, type PickerItem } from "./AvatarPicker";

// One KOL presents a session: a channel streams one session at a time with one presenter.
const maxCastSize = 1;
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
  avatarCatalogStatus,
  avatarChoices,
  ttsVoices,
  onChange,
  onAvatarChange,
  onVoiceChange,
  onRetryCatalog,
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
  avatarCatalogStatus: "loading" | "ready" | "error";
  /** Effective pick per selected host (explicit pick or the default). */
  avatarChoices: AvatarChoices;
  ttsVoices: TTSVoiceList;
  onChange: (ids: string[]) => void;
  onAvatarChange: (hostID: string, item: AvatarCatalogItem) => void;
  onVoiceChange: (hostID: string, voiceID: string) => void;
  onRetryCatalog: () => void;
  onContinue: () => void;
  onManageHosts: () => void;
}) {
  function toggleHost(hostID: string) {
    const hasConfig = configs.some(
      (config) => config.ai_host_id === hostID && config.status === "active",
    );
    if (!canOperate || !hasConfig) return;
    // Choosing another KOL replaces the current one; the KOL of a session cannot be cleared.
    if (selectedIDs.includes(hostID)) return;
    onChange([hostID]);
  }

  return (
    <section className="studio-step-surface studio-kol-step" aria-labelledby="studio-kol-title">
      <header className="studio-step-heading">
        <span>
          <Users size={16} /> Người dẫn của phiên
        </span>
        <h1 id="studio-kol-title">Chọn KOL AI</h1>
        <p>
          KOL AI là người dẫn bán hàng ảo của bạn. Mỗi phiên có một người dẫn; chọn KOL rồi chọn
          nhân vật hiển thị. Chúng tôi đã chọn sẵn một nhân vật, bạn có thể đổi nếu muốn.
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
                disabled={!canOperate || busy || !hasConfig}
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
                    {primary ? "Đang chọn" : hasConfig ? "Sẵn sàng" : "Cần cấu hình"}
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

      {avatarCatalogStatus === "loading" && (
        <p className="studio-step-status" role="status">
          Đang tải danh sách nhân vật AI...
        </p>
      )}
      {avatarCatalogStatus === "error" && (
        <div className="studio-step-alert" role="alert">
          <p>Không tải được danh sách nhân vật AI. Bạn cần chọn nhân vật trước khi tạo phiên.</p>
          <button type="button" className="studio-secondary-button" onClick={onRetryCatalog}>
            Thử lại
          </button>
        </div>
      )}
      {avatarCatalogStatus === "ready" && !avatarCatalog.some((item) => item.eligible) && (
        <div className="studio-step-alert" role="alert">
          <p>
            Chưa có nhân vật AI nào khả dụng cho gói hiện tại. Hãy liên hệ hỗ trợ hoặc nâng cấp gói.
          </p>
        </div>
      )}
      {avatarCatalog.length > 0 &&
        selectedIDs.map((hostID) => {
          const host = hosts.find((item) => item.id === hostID);
          if (!host) return null;
          const taken = takenByOthers(hostID, avatarChoices);
          const chosen = avatarChoices[hostID];
          const items: PickerItem[] = avatarCatalog.map((item) => {
            const holder = taken[item.id] && hosts.find((entry) => entry.id === taken[item.id]);
            return holder
              ? { ...item, eligible: false, note: `Đang dùng cho ${holder.name}` }
              : item;
          });
          const known = avatarCatalog.find((item) => item.id === chosen?.avatar_catalog_id);
          return (
            <section
              className="studio-avatar-choice"
              key={hostID}
              aria-labelledby={`studio-avatar-title-${hostID}`}
            >
              <h2 id={`studio-avatar-title-${hostID}`}>Nhân vật AI cho {host.name}</h2>
              <p>
                {known
                  ? `Đang chọn: ${known.display_name}${
                      known.suggested_voice_id ? ` · giọng ${known.suggested_voice_id}` : ""
                    }. Bạn có thể đổi bên dưới; lựa chọn chỉ áp dụng cho phiên này.`
                  : chosen
                    ? "Nhân vật đã chọn trước đây không còn trong danh sách. Phiên này vẫn dùng được; chọn nhân vật khác nếu muốn đổi."
                    : "Chưa có nhân vật khả dụng cho KOL này."}
              </p>
              <AvatarPicker
                idPrefix={`studio-avatar-${hostID}`}
                label={`Nhân vật AI cho ${host.name}`}
                items={items}
                value={chosen?.avatar_catalog_id ?? ""}
                disabled={!canOperate || busy}
                onChange={(item) => onAvatarChange(hostID, item)}
              />
              {chosen && (
                <div className="studio-voice-choice">
                  {ttsVoices.available && ttsVoices.voices.length > 0 ? (
                    <>
                      <label htmlFor={`studio-voice-${hostID}`}>Giọng nói</label>
                      <select
                        id={`studio-voice-${hostID}`}
                        value={chosen.voice_id}
                        disabled={!canOperate || busy}
                        onChange={(event) => onVoiceChange(hostID, event.target.value)}
                      >
                        {chosen.voice_id === "" && <option value="">Mặc định của nhân vật</option>}
                        {voiceOptions(ttsVoices.voices, chosen.voice_id).map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : (
                    <>
                      <p>Giọng sẽ dùng: {chosen.voice_id || "mặc định của nhân vật"}</p>
                      <small role="status">Danh sách giọng chưa tải được</small>
                    </>
                  )}
                </div>
              )}
            </section>
          );
        })}

      <footer className="studio-step-footer">
        <div className="studio-step-footer-copy">
          <p>
            Phiên này sẽ do KOL đang chọn dẫn. Bạn có thể đổi KOL hoặc nhân vật khi phiên còn chỉnh
            sửa được.
          </p>
        </div>
        <button
          type="button"
          className="studio-primary-button"
          onClick={onContinue}
          disabled={
            !canOperate ||
            selectedIDs.length === 0 ||
            busy ||
            avatarCatalogStatus !== "ready" ||
            !castHasDistinctAvatars(selectedIDs, avatarChoices)
          }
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
