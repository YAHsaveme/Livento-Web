import type React from "react";
import { api } from "../../api";
import { assetsReplacedBy } from "./sessionObjects";
import type {
  AIHost,
  AIHostConfig,
  Artifact,
  PlaybackConfig,
  SessionAssetAttachment,
  SessionAssetRole,
  StreamSession,
} from "../../types";

interface MediaContext {
  scriptText: string;
  setToast: React.Dispatch<React.SetStateAction<string>>;
  runAction: <T>(
    key: string,
    label: string,
    action: () => Promise<T>,
    onSuccess?: (result: T) => void,
  ) => Promise<T | undefined>;
  activeTenantID: string;
  selectedStream: StreamSession;
  activeConfig: AIHostConfig;
  activeHost: AIHost;
  setStudioMedia: React.Dispatch<React.SetStateAction<Artifact[]>>;
  setStudioAssets: React.Dispatch<React.SetStateAction<SessionAssetAttachment[]>>;
  studioAssets: SessionAssetAttachment[];
}

export function createMediaActions(context: MediaContext) {
  const {
    scriptText,
    setToast,
    runAction,
    activeTenantID,
    selectedStream,
    activeConfig,
    activeHost,
    setStudioMedia,
    setStudioAssets,
    studioAssets,
  } = context;
  async function requestMediaJob() {
    if (scriptText.trim().length < 10) {
      setToast("Vui lòng nhập kịch bản có ít nhất 10 ký tự.");
      return;
    }
    await runAction("media-job", "Gửi tác vụ tạo media", () =>
      api.requestMediaJob({
        tenant_id: activeTenantID,
        user_id: api.userID,
        session_id: selectedStream.id,
        script_id: `script-${Date.now()}`,
        script: scriptText,
        language: "vi",
        style: activeConfig.media_profile.style_preset,
        duration_ms: activeConfig.prompt_config.max_duration_sec * 1000,
        output_types: ["audio", "video", "thumbnail"],
        metadata: { ai_host_id: activeHost.id, ai_host_config_id: activeConfig.id },
      }),
    );
  }

  async function uploadStudioMedia(file: File): Promise<Artifact | null> {
    const uploaded = await runAction(
      "studio-media-upload",
      `Tải ${file.name}`,
      () => api.uploadStudioMedia(activeTenantID, file),
      (artifact) =>
        setStudioMedia((current) => [
          artifact,
          ...current.filter((item) => item.id !== artifact.id),
        ]),
    );
    return uploaded || null;
  }

  // `playback` overrides the defaults below (a placed picture carries its layout, music its volume).
  async function attachStudioMedia(
    artifact: Artifact,
    role: SessionAssetRole,
    playback?: PlaybackConfig,
  ): Promise<boolean> {
    const attached = await runAction(
      "studio-media-attach",
      role === "background"
        ? "Đổi phông nền"
        : role === "overlay"
          ? playback?.layout
            ? "Thêm ảnh lên khung hình"
            : "Đổi lớp phủ"
          : role === "audio_track"
            ? "Thêm âm thanh"
            : "Thêm video vào phiên",
      () =>
        api.attachSessionAsset(activeTenantID, selectedStream.id, artifact, role, {
          autoplay: true,
          loop: role === "background" || role === "primary_video" || role === "audio_track",
          volume: role === "audio_track" ? 0.75 : 1,
          ...(role === "audio_track"
            ? { ducking_enabled: true, ducking_level: 0.28, fade_ms: 320 }
            : {}),
          ...playback,
        }),
      (attachment) => setStudioAssets((current) => [...current, attachment]),
    );
    if (!attached) return false;
    // The new one is in place; now take the one(s) it replaces off the session (a failed removal only leaves a stale one).
    const replaced = assetsReplacedBy(studioAssets, role, playback).filter(
      (item) => item.id !== attached.id,
    );
    const removed = new Set<string>();
    await Promise.all(
      replaced.map(async (item) => {
        try {
          await api.detachSessionAsset(activeTenantID, selectedStream.id, item.id);
          removed.add(item.id);
        } catch {
          // keep the stale one; the next change retries
        }
      }),
    );
    if (removed.size > 0)
      setStudioAssets((current) => current.filter((item) => !removed.has(item.id)));
    return true;
  }

  async function updateStudioAsset(
    attachment: SessionAssetAttachment,
    playbackConfig: PlaybackConfig,
  ): Promise<boolean> {
    const updated = await runAction(
      `studio-media-update-${attachment.id}`,
      "Cập nhật media",
      () => api.updateSessionAsset(activeTenantID, selectedStream.id, attachment, playbackConfig),
      (next) =>
        setStudioAssets((current) => current.map((item) => (item.id === next.id ? next : item))),
    );
    return Boolean(updated);
  }

  async function detachStudioAsset(attachmentID: string): Promise<boolean> {
    const removed = await runAction(
      `studio-media-detach-${attachmentID}`,
      "Gỡ media khỏi phiên",
      () => api.detachSessionAsset(activeTenantID, selectedStream.id, attachmentID),
      () => setStudioAssets((current) => current.filter((item) => item.id !== attachmentID)),
    );
    return Boolean(removed);
  }
  return {
    requestMediaJob,
    uploadStudioMedia,
    attachStudioMedia,
    updateStudioAsset,
    detachStudioAsset,
  };
}
