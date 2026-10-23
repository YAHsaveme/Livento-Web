import type React from "react";
import { api } from "../../api";
import type { StreamSession, TTSVoiceProfile } from "../../types";
import { DIRECT_INPUT_DISABLED_NOTICE } from "./directInput";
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
  // P0-FB-015: live-avatar speak/chat are refused by the API on a P0 stream.
  directInputDisabled?: () => boolean;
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
    directInputDisabled,
  } = context;
  function selectVoiceProfile(profileID: string) {
    setSelectedVoiceProfileID(profileID);
    storeVoiceProfileID(activeTenantID, selectedStream.id, profileID);
  }

  async function refreshVoiceProfiles() {
    setVoiceProfilesState("loading");
    const profiles = await runAction(
      "tts-voice-profile-refresh",
      "Tải lại danh sách giọng người dẫn",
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
      input.preset ? "Tạo giọng người dẫn mẫu" : "Tạo giọng người dẫn từ audio",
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
    const removed = await runAction("tts-voice-profile-delete", "Xóa giọng người dẫn", async () => {
      await api.deleteTTSVoiceProfile(activeTenantID, profileID);
      return true;
    });
    if (!removed) return false;
    setVoiceProfiles((current) => current.filter((profile) => profile.id !== profileID));
    if (selectedVoiceProfileID === profileID) selectVoiceProfile("");
    return true;
  }

  async function speakWithLiveAvatar(text: string) {
    if (directInputDisabled?.()) {
      await runAction("live-avatar-speak", "Gửi lời dẫn tới LiveAvatar", async () => {
        throw new Error(DIRECT_INPUT_DISABLED_NOTICE);
      });
      return;
    }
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
    if (directInputDisabled?.()) {
      await runAction("live-avatar-chat", "Tạo câu trả lời và phát qua avatar", async () => {
        throw new Error(DIRECT_INPUT_DISABLED_NOTICE);
      });
      return;
    }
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
