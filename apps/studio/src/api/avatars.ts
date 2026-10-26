import { workspaces } from "../mockData";
import type { AIRuntimeAvatar, AvatarCatalogItem, TTSVoiceList } from "../types";
import { parseAvatarCatalog } from "./avatarCatalog";
import { noVoices, parseTTSVoices } from "./ttsVoices";
import { mockAvatarCatalog } from "../mockAvatarCatalog";
import type { ApiTransport } from "./transport";
import { asArray } from "./helpers";

const mockTTSVoices = [
  { id: "Hải Đăng", name: "Hải Đăng", language: "vi", gender: "male" },
  { id: "Trúc Ly", name: "Trúc Ly", language: "vi", gender: "female" },
  { id: "Minh Khang", name: "Minh Khang", language: "vi", gender: "male" },
];

export function createAvatarsApi(transport: ApiTransport) {
  const actions = {
    async listAvatarCatalog(tenantID: string): Promise<AvatarCatalogItem[]> {
      const result = await transport.request<{ avatars: unknown }>(
        `/workspaces/${tenantID}/ai-runtime/avatar-catalog`,
        { mock: { avatars: mockAvatarCatalog } },
      );
      return parseAvatarCatalog(result);
    },

    /** Voices the TTS server offers; an error or an off server is "unavailable", never a thrown failure. */
    async listTTSVoices(tenantID: string): Promise<TTSVoiceList> {
      try {
        const result = await transport.request<unknown>(
          `/workspaces/${tenantID}/ai-runtime/tts-voices`,
          { mock: { available: true, voices: mockTTSVoices }, fallbackOnError: false },
        );
        return parseTTSVoices(result);
      } catch {
        return noVoices;
      }
    },

    /** A short WAV of one offered voice saying `text`; failures throw so the button can say why. */
    async previewTTSVoice(tenantID: string, voiceID: string, text: string): Promise<Blob> {
      return transport.request<Blob>(`/workspaces/${tenantID}/ai-runtime/tts-voices/preview`, {
        method: "POST",
        body: { voice_id: voiceID, text },
        responseType: "blob",
        fallbackOnError: false,
      });
    },

    async createAIRuntimeAvatar(
      tenantID: string,
      input: {
        ai_host_id: string;
        ai_host_config_id?: string;
        scope?: "half" | "full";
        ref_photo_url?: string;
        voice?: string;
      },
    ): Promise<AIRuntimeAvatar> {
      return transport.request<AIRuntimeAvatar>(`/workspaces/${tenantID}/ai-runtime/avatars/`, {
        method: "POST",
        body: input,
        fallbackOnError: false,
      });
    },

    async listAIRuntimeAvatars(tenantID: string, aiHostID?: string): Promise<AIRuntimeAvatar[]> {
      const query = aiHostID ? `?ai_host_id=${encodeURIComponent(aiHostID)}` : "";
      const result = await transport.request<{ avatars: AIRuntimeAvatar[] }>(
        `/workspaces/${tenantID}/ai-runtime/avatars/${query}`,
        {
          mock: { avatars: [] },
        },
      );
      return asArray(result.avatars);
    },

    async getAIRuntimeAvatar(tenantID: string, avatarID: string): Promise<AIRuntimeAvatar> {
      return transport.request<AIRuntimeAvatar>(
        `/workspaces/${tenantID}/ai-runtime/avatars/${avatarID}/`,
        {
          fallbackOnError: false,
        },
      );
    },

    async updateAIRuntimeAvatar(
      tenantID: string,
      avatarID: string,
      input: { scope?: "half" | "full"; ref_photo_url?: string; voice?: string },
    ): Promise<AIRuntimeAvatar> {
      return transport.request<AIRuntimeAvatar>(
        `/workspaces/${tenantID}/ai-runtime/avatars/${avatarID}/`,
        {
          method: "PUT",
          body: input,
          fallbackOnError: false,
        },
      );
    },

    async deleteAIRuntimeAvatar(tenantID: string, avatarID: string): Promise<void> {
      await transport.request(`/workspaces/${tenantID}/ai-runtime/avatars/${avatarID}/`, {
        method: "DELETE",
        fallbackOnError: false,
      });
    },

    async regenerateAIRuntimeAvatarIdle(
      tenantID: string,
      avatarID: string,
    ): Promise<Record<string, unknown>> {
      return transport.request<Record<string, unknown>>(
        `/workspaces/${tenantID}/ai-runtime/avatars/${avatarID}/idle/regenerate`,
        {
          method: "POST",
          fallbackOnError: false,
        },
      );
    },
  };
  return actions;
}
