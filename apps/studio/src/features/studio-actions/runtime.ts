import type React from "react";
import { api, ApiError } from "../../api";
import type {
  AIRuntimeCatalogPreparation,
  AIRuntimeMediaSource,
  AIRuntimeRuntimeConfig,
  AIRuntimeSession,
  LiveAvatarHealth,
  LiveAvatarMediaToken,
  LiveAvatarSession,
  MerchantPreparation,
  StreamSession,
} from "../../types";
import type { AIRuntimeScriptSetBindingResponse } from "../../api/transport";
import { catalogPreparationFromSession } from "./support";
import { requireAppliedCommand } from "./executionOutcome";
import { startGuidedPreparation, withGuidedErrors } from "./guidedSession";

interface RuntimeContext {
  upsertStream: (stream: StreamSession) => void;
  refreshProfessionalStudio: () => Promise<void>;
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
  setMerchantPreparation: React.Dispatch<React.SetStateAction<MerchantPreparation | null>>;
  setMerchantPreparationBinding: React.Dispatch<
    React.SetStateAction<AIRuntimeScriptSetBindingResponse | null>
  >;
  setRuntimeMediaSources: React.Dispatch<React.SetStateAction<AIRuntimeMediaSource[]>>;
  liveAvatarHealth: LiveAvatarHealth | null;
  setLiveAvatarSession: React.Dispatch<React.SetStateAction<LiveAvatarSession | null>>;
  setLiveAvatarMediaToken: React.Dispatch<React.SetStateAction<LiveAvatarMediaToken | null>>;
}

export function createRuntimeActions(context: RuntimeContext) {
  const {
    upsertStream,
    refreshProfessionalStudio,
    runAction,
    activeTenantID,
    selectedStream,
    selectedAvatarID,
    setRuntimeSession,
    setRuntimeCatalog,
    setMerchantPreparation,
    setMerchantPreparationBinding,
    setRuntimeMediaSources,
    liveAvatarHealth,
    setLiveAvatarSession,
    setLiveAvatarMediaToken,
  } = context;
  function applyMerchantPreparation(preparation: MerchantPreparation) {
    setMerchantPreparation(preparation);
    setMerchantPreparationBinding(null);
  }
  async function startAIRuntime() {
    const prepared = await runAction(
      "ai-runtime-start",
      "Bắt đầu chuẩn bị",
      () =>
        withGuidedErrors(async () => {
          let current: StreamSession;
          try {
            current = await startGuidedPreparation(api, activeTenantID, selectedStream.id);
          } catch (error) {
            // A lost response can follow a committed start. Reconcile the status
            // so the editor will not attempt a draft-only save on the next retry.
            await api
              .getStream(activeTenantID, selectedStream.id)
              .then(upsertStream)
              .catch(() => {});
            throw error;
          }
          upsertStream(current);
          const readiness = await api.getStreamReadiness(activeTenantID, current.id);
          if (readiness.preparation_mode !== "legacy") {
            // FIND-1 owns start/adoption for P0. Retrying the UI only polls the
            // existing generation and cannot create a second Runtime session.
            for (let attempt = 0; attempt < 16; attempt += 1) {
              try {
                const session = await api.getAIRuntimeSession(activeTenantID, current.id);
                if (session.status === "active") return { session, media_sources: [] };
                if (session.status === "failed" || session.status === "stopped")
                  throw new Error(session.last_error || "KOL chưa thể bắt đầu chuẩn bị.");
              } catch (error) {
                if (!(error instanceof ApiError && error.status === 404)) throw error;
              }
              await new Promise((resolve) => window.setTimeout(resolve, 750));
            }
            throw new Error(
              "Phiên đang chuẩn bị; máy chủ chưa xác nhận KOL hoạt động. Hãy đồng bộ lại.",
            );
          }
          const result = await api.startAIRuntimeSession(activeTenantID, selectedStream.id, {
            avatar_id: selectedAvatarID || undefined,
            is_sandbox: selectedStream.status !== "live",
          });
          const runtimeConfig = selectedStream.metadata?.ai_runtime_config;
          try {
            if (
              runtimeConfig &&
              typeof runtimeConfig === "object" &&
              !Array.isArray(runtimeConfig)
            ) {
              await api.applyAIRuntimeConfig(
                activeTenantID,
                selectedStream.id,
                runtimeConfig as AIRuntimeRuntimeConfig,
              );
            }
            return result;
          } catch (error) {
            await api.stopAIRuntime(activeTenantID, selectedStream.id).catch(() => undefined);
            throw error;
          }
        }),
      (result) => {
        setRuntimeSession(result.session);
        setRuntimeCatalog(catalogPreparationFromSession(result.session));
        setRuntimeMediaSources(result.media_sources || []);
      },
    );
    // A successful refresh must not overwrite a preparation error with a
    // misleading success toast.
    if (prepared) await refreshProfessionalStudio();
  }

  async function stopAIRuntime() {
    await runAction(
      "ai-runtime-stop",
      "Dừng KOL AI",
      async () => {
        const session = await api.getAIRuntimeSession(activeTenantID, selectedStream.id);
        const readiness = await api.getStreamReadiness(activeTenantID, selectedStream.id);
        if (readiness.preparation_mode !== "legacy") {
          requireAppliedCommand(
            await api.requestAIRuntimeCommand(
              activeTenantID,
              selectedStream.id,
              "end",
              crypto.randomUUID(),
              new Date().toISOString(),
            ),
          );
          return api.getAIRuntimeSession(activeTenantID, selectedStream.id);
        }
        return api.stopAIRuntime(activeTenantID, selectedStream.id);
      },
      (session) => {
        setRuntimeSession(session);
        setRuntimeMediaSources([]);
      },
    );
  }

  async function interruptAIRuntime() {
    await runAction("ai-runtime-interrupt", "Ngắt lời KOL AI", async () => {
      const readiness = await api.getStreamReadiness(activeTenantID, selectedStream.id);
      if (readiness.preparation_mode !== "legacy") {
        const result = await api.requestAIRuntimeCommand(
          activeTenantID,
          selectedStream.id,
          "interrupt",
          crypto.randomUUID(),
          new Date().toISOString(),
        );
        return requireAppliedCommand(result);
      }
      return api.interruptAIRuntime(activeTenantID, selectedStream.id);
    });
  }

  async function sayWithAIRuntime(text: string) {
    await runAction("ai-runtime-say", "Gửi lời dẫn cho KOL AI", () =>
      api.sayWithAIRuntime(activeTenantID, selectedStream.id, text),
    );
  }

  async function prepareAIRuntimeCatalog() {
    await runAction(
      "merchant-preparation-create",
      "Chuẩn bị dữ kiện sản phẩm để rà soát",
      () => api.createMerchantPreparation(activeTenantID, selectedStream.id),
      applyMerchantPreparation,
    );
  }

  async function createMerchantPreparation() {
    await runAction(
      "merchant-preparation-create",
      "Chuẩn bị dữ kiện sản phẩm để rà soát",
      () => api.createMerchantPreparation(activeTenantID, selectedStream.id),
      applyMerchantPreparation,
    );
  }

  async function saveMerchantPreparationDrafts(
    drafts: Array<{ product_id: string; display_text: string; spoken_text?: string }>,
  ) {
    await runAction(
      "merchant-preparation-drafts",
      "Lưu bản thảo kịch bản để rà soát",
      () => api.saveMerchantPreparationDrafts(activeTenantID, selectedStream.id, drafts),
      applyMerchantPreparation,
    );
  }

  async function submitMerchantPreparation(productIDs: string[]) {
    await runAction(
      "merchant-preparation-review",
      "Kiểm tra kịch bản theo dữ kiện đã duyệt",
      () => api.submitMerchantPreparation(activeTenantID, selectedStream.id, productIDs),
      applyMerchantPreparation,
    );
  }

  async function approveMerchantPreparation(
    productIDs: string[],
    versionIDs: Record<string, string>,
  ) {
    await runAction(
      "merchant-preparation-approve",
      "Phê duyệt kịch bản đã kiểm tra",
      () =>
        api.approveMerchantPreparation(activeTenantID, selectedStream.id, productIDs, versionIDs),
      applyMerchantPreparation,
    );
  }

  async function bindMerchantPreparation() {
    // A failed/stale bind attempt must not leave a prior receipt looking ready.
    setMerchantPreparationBinding(null);
    await runAction(
      "merchant-preparation-bind",
      "Gắn đúng kịch bản đã phê duyệt vào phiên phát",
      () => api.bindMerchantPreparation(activeTenantID, selectedStream.id),
      setMerchantPreparationBinding,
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
    createMerchantPreparation,
    saveMerchantPreparationDrafts,
    submitMerchantPreparation,
    approveMerchantPreparation,
    bindMerchantPreparation,
    openAIRuntimePreview,
    startLiveAvatar,
    stopLiveAvatar,
    openLiveAvatarPreview,
  };
}
