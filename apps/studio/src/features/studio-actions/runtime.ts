import type React from "react";
import { api } from "../../api";
import type {
  AIRuntimeCatalogPreparation,
  AIRuntimeMediaSource,
  AIRuntimeRuntimeConfig,
  AIRuntimeSession,
  LiveAvatarHealth,
  LiveAvatarMediaToken,
  LiveAvatarSession,
  StreamSession,
} from "../../types";
import { catalogPreparationFromSession } from "./support";

interface RuntimeContext {
  runAction: <T>(
    key: string,
    label: string,
    action: () => Promise<T>,
    onSuccess?: (result: T) => void,
  ) => Promise<T | undefined>;
  activeTenantID: string;
  selectedStream: StreamSession;
  selectedAvatarID: string;
  setRuntimeSession: React.Dispatch<React.SetStateAction<AIRuntimeSession | null>>;
  setRuntimeCatalog: React.Dispatch<React.SetStateAction<AIRuntimeCatalogPreparation | null>>;
  setRuntimeMediaSources: React.Dispatch<React.SetStateAction<AIRuntimeMediaSource[]>>;
  liveAvatarHealth: LiveAvatarHealth | null;
  setLiveAvatarSession: React.Dispatch<React.SetStateAction<LiveAvatarSession | null>>;
  setLiveAvatarMediaToken: React.Dispatch<React.SetStateAction<LiveAvatarMediaToken | null>>;
}

export function createRuntimeActions(context: RuntimeContext) {
  const {
    runAction,
    activeTenantID,
    selectedStream,
    selectedAvatarID,
    setRuntimeSession,
    setRuntimeCatalog,
    setRuntimeMediaSources,
    liveAvatarHealth,
    setLiveAvatarSession,
    setLiveAvatarMediaToken,
  } = context;
  async function startAIRuntime() {
    await runAction(
      "ai-runtime-start",
      "Khởi động KOL AI",
      async () => {
        const result = await api.startAIRuntimeSession(activeTenantID, selectedStream.id, {
          avatar_id: selectedAvatarID || undefined,
          is_sandbox: selectedStream.status !== "live",
        });
        const runtimeConfig = selectedStream.metadata?.ai_runtime_config;
        const scriptSetID = selectedStream.metadata?.ai_runtime_script_set_id;
        try {
          if (runtimeConfig && typeof runtimeConfig === "object" && !Array.isArray(runtimeConfig)) {
            await api.applyAIRuntimeConfig(
              activeTenantID,
              selectedStream.id,
              runtimeConfig as AIRuntimeRuntimeConfig,
            );
          }
          if (typeof scriptSetID === "string" && scriptSetID.trim()) {
            await api.bindAIRuntimeScriptSet(activeTenantID, selectedStream.id, scriptSetID.trim());
          }
          return result;
        } catch (error) {
          await api.stopAIRuntime(activeTenantID, selectedStream.id).catch(() => undefined);
          throw error;
        }
      },
      (result) => {
        setRuntimeSession(result.session);
        setRuntimeCatalog(catalogPreparationFromSession(result.session));
        setRuntimeMediaSources(result.media_sources || []);
      },
    );
  }

  async function stopAIRuntime() {
    await runAction(
      "ai-runtime-stop",
      "Dừng KOL AI",
      () => api.stopAIRuntime(activeTenantID, selectedStream.id),
      (session) => {
        setRuntimeSession(session);
        setRuntimeMediaSources([]);
      },
    );
  }

  async function interruptAIRuntime() {
    await runAction("ai-runtime-interrupt", "Ngắt lời KOL AI", () =>
      api.interruptAIRuntime(activeTenantID, selectedStream.id),
    );
  }

  async function sayWithAIRuntime(text: string) {
    await runAction("ai-runtime-say", "Gửi lời dẫn cho KOL AI", () =>
      api.sayWithAIRuntime(activeTenantID, selectedStream.id, text),
    );
  }

  async function prepareAIRuntimeCatalog() {
    await runAction(
      "ai-runtime-catalog",
      "Chuẩn bị sản phẩm và kịch bản bán hàng",
      () => api.prepareAIRuntimeCatalog(activeTenantID, selectedStream.id),
      setRuntimeCatalog,
    );
  }

  async function openAIRuntimePreview() {
    await runAction(
      "ai-runtime-preview",
      "Mở màn hình KOL AI",
      () => api.mintAIRuntimeMediaSources(activeTenantID, selectedStream.id),
      (result) => setRuntimeMediaSources(result.sources),
    );
  }

  async function startLiveAvatar() {
    await runAction(
      "live-avatar-start",
      liveAvatarHealth?.sandbox_default
        ? "Bắt đầu avatar tương tác dùng thử"
        : "Bắt đầu avatar tương tác",
      () =>
        api.startLiveAvatarSession(activeTenantID, selectedStream.id, {
          is_sandbox: liveAvatarHealth?.sandbox_default ?? true,
          quality: "high",
          encoding: "H264",
        }),
      (result) => {
        setLiveAvatarSession(result.session);
        setLiveAvatarMediaToken(result.media || null);
      },
    );
  }

  async function stopLiveAvatar() {
    await runAction(
      "live-avatar-stop",
      "Dừng LiveAvatar",
      () => api.stopLiveAvatar(activeTenantID, selectedStream.id),
      (session) => {
        setLiveAvatarSession(session);
        setLiveAvatarMediaToken(null);
      },
    );
  }

  async function openLiveAvatarPreview() {
    await runAction(
      "live-avatar-preview",
      "Mở màn hình avatar tương tác",
      () => api.getLiveAvatarMedia(activeTenantID, selectedStream.id),
      setLiveAvatarMediaToken,
    );
  }
  return {
    startAIRuntime,
    stopAIRuntime,
    interruptAIRuntime,
    sayWithAIRuntime,
    prepareAIRuntimeCatalog,
    openAIRuntimePreview,
    startLiveAvatar,
    stopLiveAvatar,
    openLiveAvatarPreview,
  };
}
