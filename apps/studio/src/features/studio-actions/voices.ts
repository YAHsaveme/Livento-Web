import type React from "react";
import { api } from "../../api";
import type { StreamSession, TTSVoiceProfile } from "../../types";
import { storeVoiceProfileID } from "./support";

interface VoicesContext {
  setSelectedVoiceProfileID: React.Dispatch<React.SetStateAction<string>>;
  activeTenantID: string;
  selectedStream: StreamSession;
  setVoiceProfilesState: React.Dispatch<
    React.SetStateAction<"ready" | "idle" | "loading" | "error">
  >;
  runAction: <T>(
    key: string,
    label: string,
    action: () => Promise<T>,
    onSuccess?: (result: T) => void,
  ) => Promise<T | undefined>;
  setVoiceProfiles: React.Dispatch<React.SetStateAction<TTSVoiceProfile[]>>;
  selectedVoiceProfileID: string;
}

export function createVoicesActions(context: VoicesContext) {
  const {
    setSelectedVoiceProfileID,
    activeTenantID,
    selectedStream,
    setVoiceProfilesState,
    runAction,
    setVoiceProfiles,
    selectedVoiceProfileID,
  } = context;
  function selectVoiceProfile(profileID: string) {
    setSelectedVoiceProfileID(profileID);
    storeVoiceProfileID(activeTenantID, selectedStream.id, profileID);
  }

  async function refreshVoiceProfiles() {
    setVoiceProfilesState("loading");
    const profiles = await runAction(
      "tts-voice-profile-refresh",
      "Tải lại danh sách giọng KOL",
      () => api.listTTSVoiceProfiles(activeTenantID),
    );
    if (!profiles) {
      setVoiceProfilesState("error");
      return;
    }
    setVoiceProfiles(profiles);
    setVoiceProfilesState("ready");
    if (
      selectedVoiceProfileID &&
      !profiles.some((profile) => profile.id === selectedVoiceProfileID)
    ) {
      selectVoiceProfile("");
    }
  }

  async function createVoiceProfile(input: {
    displayName: string;
    style: string;
    preset: boolean;
    referenceWAV?: Blob;
    idempotencyKey: string;
  }) {
    const { idempotencyKey, ...profileInput } = input;
    const result = await runAction(
      "tts-voice-profile-create",
      input.preset ? "Tạo giọng KOL mẫu" : "Tạo giọng KOL từ audio",
      () => api.createTTSVoiceProfile(activeTenantID, profileInput, idempotencyKey),
    );
    if (!result) return false;
    setVoiceProfiles((current) => [
      ...current.filter((profile) => profile.id !== result.profile.id),
      result.profile,
    ]);
    setVoiceProfilesState("ready");
    selectVoiceProfile(result.profile.id);
    return true;
  }

  async function deleteVoiceProfile(profileID: string) {
    const removed = await runAction("tts-voice-profile-delete", "Xóa giọng KOL", async () => {
      await api.deleteTTSVoiceProfile(activeTenantID, profileID);
      return true;
    });
    if (!removed) return false;
    setVoiceProfiles((current) => current.filter((profile) => profile.id !== profileID));
    if (selectedVoiceProfileID === profileID) selectVoiceProfile("");
    return true;
  }

  async function speakWithLiveAvatar(text: string) {
    await runAction("live-avatar-speak", "Gửi lời dẫn tới LiveAvatar", () =>
      api.speakWithLiveAvatar(
        activeTenantID,
        selectedStream.id,
        text,
        selectedVoiceProfileID || undefined,
      ),
    );
  }

  async function chatWithLiveAvatar(message: string) {
    await runAction("live-avatar-chat", "Tạo câu trả lời và phát qua avatar", () =>
      api.chatWithLiveAvatar(
        activeTenantID,
        selectedStream.id,
        message,
        selectedVoiceProfileID || undefined,
      ),
    );
  }

  async function commandLiveAvatar(command: "interrupt" | "listening/start" | "listening/stop") {
    const labels = {
      interrupt: "Ngắt lời LiveAvatar",
      "listening/start": "Bật trạng thái lắng nghe",
      "listening/stop": "Tắt trạng thái lắng nghe",
    };
    await runAction(`live-avatar-${command.replace("/", "-")}`, labels[command], () =>
      api.commandLiveAvatar(activeTenantID, selectedStream.id, command),
    );
  }
  return {
    selectVoiceProfile,
    refreshVoiceProfiles,
    createVoiceProfile,
    deleteVoiceProfile,
    speakWithLiveAvatar,
    chatWithLiveAvatar,
    commandLiveAvatar,
  };
}
