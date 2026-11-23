import { Bot, Check, Plus, Users } from "lucide-react";
import { useState } from "react";
import grahamPortrait from "../../../assets/liveavatar-graham-black-suit.webp";
import type { AIHost, AIHostConfig, AvatarCatalogItem, TTSVoiceList } from "../../types";
import {
  castHasDistinctAvatars,
  continueBlockedReason,
  takenByOthers,
  voiceOptions,
  needsVoiceQuestion,
  suggestedVoiceName,
  voiceInUseLabel,
  voiceLabel as voiceNameFor,
  type AvatarChoices,
} from "../../features/avatar-picker/logic";
import { previewLine } from "../../features/avatar-picker/voicePreview";
import { AvatarPicker, type PickerItem } from "./AvatarPicker";
import { VoicePreviewButton } from "./VoicePreviewButton";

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
  byokAllowed,
  avatarChoices,
  ttsVoices,
  onPreviewVoice,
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
  byokAllowed?: boolean;
  /** Effective pick per selected host (explicit pick or the default). */
  avatarChoices: AvatarChoices;
  ttsVoices: TTSVoiceList;
  onPreviewVoice: (voiceID: string, text: string) => Promise<Blob>;
  onChange: (ids: string[]) => void;
  onAvatarChange: (hostID: string, item: AvatarCatalogItem, keepVoice?: string) => void;
  onVoiceChange: (hostID: string, voiceID: string) => void;
  onRetryCatalog: () => void;
  onContinue: () => void;
  onManageHosts: () => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pending, setPending] = useState<{ hostID: string; item: AvatarCatalogItem } | null>(null);

  function toggleHost(hostID: string) {
    const hasConfig = configs.some(
      (config) => config.ai_host_id === hostID && config.status === "active",
    );
    if (!canOperate || !hasConfig) return;
    // Choosing another KOL replaces the current one; the KOL of a session cannot be cleared.
    if (selectedIDs.includes(hostID)) return;
    onChange([hostID]);
  }

  const blockedReason = continueBlockedReason({
    canOperate,
    busy,
    hostCount: hosts.length,
    readyHostCount: hosts.filter((host) =>
      configs.some((config) => config.ai_host_id === host.id && config.status === "active"),
    ).length,
    selectedCount: selectedIDs.length,
    catalogReady: avatarCatalogStatus === "ready" && avatarCatalog.some((item) => item.eligible),
    allHaveDistinctAvatar: castHasDistinctAvatars(selectedIDs, avatarChoices),
  });

  return (
    <section className="studio-step-surface studio-kol-step" aria-labelledby="studio-kol-title">
      <header className="studio-step-heading">
        <span>
          <Users size={16} /> Người dẫn của phiên
        </span>
        <h1 id="studio-kol-title">Chọn người dẫn AI</h1>
        <p>
          Người dẫn AI bán hàng thay bạn: có tên, diện mạo và giọng nói riêng. Chúng tôi đã chọn sẵn
          diện mạo, bạn có thể đổi nếu muốn.
        </p>
      </header>

      {hosts.length > 0 ? (
        <div className="studio-kol-grid" role="group" aria-label="Danh sách người dẫn AI">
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
                  <small>{host.description || "Người dẫn AI của không gian làm việc"}</small>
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
          <h2>Chưa có người dẫn AI</h2>
          <p>Chưa có hồ sơ người dẫn. Hãy nhờ chủ sở hữu kiểm tra thiết lập không gian làm việc.</p>
          <button type="button" className="studio-secondary-button" onClick={onManageHosts}>
            Quản lý người dẫn AI
          </button>
        </div>
      )}

      {avatarCatalogStatus === "loading" && (
        <p className="studio-step-status" role="status">
          Đang tải danh sách diện mạo...
        </p>
      )}
      {avatarCatalogStatus === "error" && (
        <div className="studio-step-alert" role="alert">
          <p>Không tải được danh sách diện mạo. Bạn cần chọn diện mạo trước khi tạo phiên.</p>
          <button type="button" className="studio-secondary-button" onClick={onRetryCatalog}>
            Thử lại
          </button>
        </div>
      )}
      {avatarCatalogStatus === "ready" && !avatarCatalog.some((item) => item.eligible) && (
        <div className="studio-step-alert" role="alert">
          <p>
            Chưa có diện mạo nào khả dụng cho gói hiện tại. Hãy liên hệ hỗ trợ hoặc nâng cấp gói.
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
          const voices = ttsVoices.available ? ttsVoices.voices : [];
          const voiceLabel = (id: string) => voiceNameFor(id, voices);
          const pendingItem = pending?.hostID === hostID ? pending.item : null;
          // Changing the look keeps a voice the shop chose on purpose unless the shop says otherwise.
          function pickAvatar(item: AvatarCatalogItem) {
            if (needsVoiceQuestion(chosen, known, item)) {
              setPending({ hostID, item });
              return;
            }
            setPending(null);
            onAvatarChange(hostID, item);
          }
          return (
            <section
              className="studio-avatar-choice studio-host-block"
              key={hostID}
              aria-labelledby={`studio-avatar-title-${hostID}`}
            >
              <h2 id={`studio-avatar-title-${hostID}`}>Người dẫn AI</h2>
              <div className="studio-host-summary">
                {known?.thumbnail_url ? (
                  <img src={known.thumbnail_url} alt={`Diện mạo ${known.display_name}`} />
                ) : (
                  <span className="studio-host-summary-placeholder" aria-hidden="true">
                    {initials(host.name)}
                  </span>
                )}
                <dl>
                  <div>
                    <dt>Tên người dẫn</dt>
                    <dd>
                      <strong>{host.name}</strong>
                      <small>Dùng trong lời giới thiệu.</small>
                    </dd>
                  </div>
                  <div>
                    <dt>Diện mạo</dt>
                    <dd>
                      <strong>{known ? known.display_name : "Chưa chọn"}</strong>
                      <button
                        type="button"
                        className="studio-secondary-button"
                        aria-expanded={pickerOpen}
                        onClick={() => setPickerOpen((open) => !open)}
                      >
                        {pickerOpen ? "Xong" : "Đổi"}
                      </button>
                    </dd>
                  </div>
                </dl>
              </div>
              {known && chosen && (
                <p className="studio-host-oneline">
                  {host.name} · Diện mạo {known.display_name} · Giọng {voiceLabel(chosen.voice_id)}
                </p>
              )}
              {!known && chosen && (
                <p>
                  Diện mạo đã chọn trước đây không còn trong danh sách. Phiên này vẫn dùng được; bấm
                  Đổi nếu muốn chọn diện mạo khác.
                </p>
              )}
              {!chosen && <p>Chưa có diện mạo khả dụng cho người dẫn này.</p>}
              {(pickerOpen || !known) && (
                <AvatarPicker
                  idPrefix={`studio-avatar-${hostID}`}
                  label={`Diện mạo của ${host.name}`}
                  items={items}
                  voices={voices}
                  byokAllowed={byokAllowed}
                  value={chosen?.avatar_catalog_id ?? ""}
                  disabled={!canOperate || busy}
                  onChange={pickAvatar}
                />
              )}
              {pendingItem && chosen && (
                <div
                  className="studio-voice-ask"
                  role="group"
                  aria-label="Giọng nói khi đổi diện mạo"
                >
                  <p>
                    Diện mạo {pendingItem.display_name} gợi ý giọng{" "}
                    {suggestedVoiceName(pendingItem.suggested_voice_id, voices) ??
                      pendingItem.suggested_voice_id}
                    .
                  </p>
                  <button
                    type="button"
                    className="studio-secondary-button"
                    onClick={() => {
                      onAvatarChange(hostID, pendingItem, chosen.voice_id);
                      setPending(null);
                    }}
                  >
                    Giữ giọng hiện tại
                  </button>
                  <button
                    type="button"
                    className="studio-secondary-button"
                    onClick={() => {
                      onAvatarChange(hostID, pendingItem);
                      setPending(null);
                    }}
                  >
                    Dùng giọng gợi ý
                  </button>
                </div>
              )}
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
                        {voiceOptions(ttsVoices.voices, chosen.voice_id).map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      {chosen.voice_id && (
                        <VoicePreviewButton
                          voiceID={chosen.voice_id}
                          text={previewLine(known?.sample_line)}
                          disabled={!canOperate}
                          onPreview={onPreviewVoice}
                        />
                      )}
                      {known?.suggested_voice_id && (
                        <small>
                          Giọng gợi ý:{" "}
                          {suggestedVoiceName(known.suggested_voice_id, voices) ??
                            known.suggested_voice_id}
                        </small>
                      )}
                    </>
                  ) : (
                    <>
                      <p>
                        Giọng sẽ dùng: {voiceInUseLabel(chosen.voice_id, known?.suggested_voice_id)}
                      </p>
                      <small role="status">Danh sách giọng chưa tải được</small>
                    </>
                  )}
                </div>
              )}
              <details className="studio-host-style">
                <summary>Cách dẫn</summary>
                <p>Phong cách và hướng dẫn bán hàng của người dẫn chỉnh ở mục Người dẫn AI.</p>
                <button type="button" className="studio-secondary-button" onClick={onManageHosts}>
                  Mở Người dẫn AI
                </button>
              </details>
            </section>
          );
        })}

      <footer className="studio-step-footer">
        <div className="studio-step-footer-copy">
          <p>
            Phiên này sẽ do người dẫn đang chọn dẫn. Bạn có thể đổi người dẫn hoặc diện mạo khi
            phiên còn chỉnh sửa được.
          </p>
          {blockedReason && (
            <p id="studio-kol-blocked" className="studio-step-footer-reason" role="status">
              {blockedReason}
            </p>
          )}
        </div>
        <button
          type="button"
          className="studio-primary-button"
          onClick={onContinue}
          aria-describedby={blockedReason ? "studio-kol-blocked" : undefined}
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
