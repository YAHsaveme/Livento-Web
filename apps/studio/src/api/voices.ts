import { workspaces } from "../mockData";
import type {
  LiveAvatarHealth,
  LiveAvatarMediaToken,
  LiveAvatarSession,
  LiveAvatarSessionStart,
  LiveAvatarSpeechResult,
  TTSVoiceProfile,
  TTSVoiceProfileResult,
} from "../types";
import type { ApiTransport } from "./transport";
import { delay } from "./helpers";

export function createVoicesApi(transport: ApiTransport) {
  const actions = {
    async getLiveAvatarHealth(tenantID: string): Promise<LiveAvatarHealth> {
      return transport.request<LiveAvatarHealth>(`/workspaces/${tenantID}/live-avatar/health`, {
        mock: {
          ok: false,
          enabled: false,
          configured: false,
          mode: "LITE",
          sandbox_default: true,
          production_avatar_configured: false,
          llm_configured: false,
          tts_configured: false,
        },
      });
    },

    async startLiveAvatarSession(
      tenantID: string,
      streamSessionID: string,
      input: { avatar_id?: string; is_sandbox?: boolean; quality?: string; encoding?: string } = {},
    ): Promise<LiveAvatarSessionStart> {
      return transport.request<LiveAvatarSessionStart>(
        `/workspaces/${tenantID}/live-avatar/sessions/${streamSessionID}/start`,
        {
          method: "POST",
          body: input,
          fallbackOnError: false,
        },
      );
    },

    async getLiveAvatarSession(
      tenantID: string,
      streamSessionID: string,
    ): Promise<LiveAvatarSession> {
      return transport.request<LiveAvatarSession>(
        `/workspaces/${tenantID}/live-avatar/sessions/${streamSessionID}/`,
        {
          fallbackOnError: false,
        },
      );
    },

    async getLiveAvatarMedia(
      tenantID: string,
      streamSessionID: string,
    ): Promise<LiveAvatarMediaToken> {
      return transport.request<LiveAvatarMediaToken>(
        `/workspaces/${tenantID}/live-avatar/sessions/${streamSessionID}/media`,
        {
          fallbackOnError: false,
        },
      );
    },

    async listTTSVoiceProfiles(tenantID: string): Promise<TTSVoiceProfile[]> {
      const response = await transport.request<{ profiles: TTSVoiceProfile[] }>(
        `/workspaces/${tenantID}/live-avatar/voice-profiles/`,
        { mock: { profiles: [] } },
      );
      return response.profiles;
    },

    async createTTSVoiceProfile(
      tenantID: string,
      input: { displayName: string; style: string; preset: boolean; referenceWAV?: Blob },
      idempotencyKey = `web-voice-profile-${crypto.randomUUID()}`,
    ): Promise<TTSVoiceProfileResult> {
      const query = new URLSearchParams({
        display_name: input.displayName,
        style: input.style,
        preset: String(input.preset),
      });
      const now = new Date().toISOString();
      const demoResult: TTSVoiceProfileResult = {
        profile: {
          id: crypto.randomUUID(),
          profile_kind: input.preset ? "preset" : "cloned",
          display_name: input.displayName,
          style: input.style,
          status: "active",
          created_at: now,
          updated_at: now,
        },
        replayed: false,
      };
      if (transport.mode === "mock") return delay(demoResult);
      return transport.request<TTSVoiceProfileResult>(
        `/workspaces/${tenantID}/live-avatar/voice-profiles/?${query.toString()}`,
        {
          method: "POST",
          rawBody: input.preset ? undefined : input.referenceWAV,
          contentType: input.preset ? undefined : "audio/wav",
          idempotencyKey,
          fallbackOnError: false,
        },
      );
    },

    async deleteTTSVoiceProfile(tenantID: string, voiceProfileID: string): Promise<void> {
      if (transport.mode === "mock") return delay(undefined);
      return transport.request<void>(
        `/workspaces/${tenantID}/live-avatar/voice-profiles/${encodeURIComponent(voiceProfileID)}`,
        { method: "DELETE", fallbackOnError: false },
      );
    },

    async speakWithLiveAvatar(
      tenantID: string,
      streamSessionID: string,
      text: string,
      voiceProfileID?: string,
    ): Promise<LiveAvatarSpeechResult> {
      return transport.request<LiveAvatarSpeechResult>(
        `/workspaces/${tenantID}/live-avatar/sessions/${streamSessionID}/speak`,
        {
          method: "POST",
          body: { text, ...(voiceProfileID ? { voice_profile_id: voiceProfileID } : {}) },
          fallbackOnError: false,
        },
      );
    },

    async chatWithLiveAvatar(
      tenantID: string,
      streamSessionID: string,
      message: string,
      voiceProfileID?: string,
    ): Promise<LiveAvatarSpeechResult> {
      return transport.request<LiveAvatarSpeechResult>(
        `/workspaces/${tenantID}/live-avatar/sessions/${streamSessionID}/chat`,
        {
          method: "POST",
          body: { message, ...(voiceProfileID ? { voice_profile_id: voiceProfileID } : {}) },
          fallbackOnError: false,
        },
      );
    },

    async commandLiveAvatar(
      tenantID: string,
      streamSessionID: string,
      command: "interrupt" | "listening/start" | "listening/stop",
    ): Promise<{ ok: boolean }> {
      return transport.request<{ ok: boolean }>(
        `/workspaces/${tenantID}/live-avatar/sessions/${streamSessionID}/${command}`,
        {
          method: "POST",
          fallbackOnError: false,
        },
      );
    },

    async stopLiveAvatar(tenantID: string, streamSessionID: string): Promise<LiveAvatarSession> {
      return transport.request<LiveAvatarSession>(
        `/workspaces/${tenantID}/live-avatar/sessions/${streamSessionID}/stop`,
        {
          method: "POST",
          fallbackOnError: false,
        },
      );
    },
  };
  return actions;
}
