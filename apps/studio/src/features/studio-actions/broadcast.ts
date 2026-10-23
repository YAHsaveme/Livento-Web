import type React from "react";
import { api } from "../../api";
import type { ToastTicket } from "./runAction";
import type {
  Artifact,
  BroadcastDestination,
  CommentRelayGrant,
  CreateBroadcastDestinationInput,
  CreatedCommentRelayGrant,
  LiveKitEgress,
  StreamSession,
} from "../../types";

interface BroadcastContext {
  runAction: <T>(
    key: string,
    label: string,
    action: () => Promise<T>,
    onSuccess?: (result: T) => void,
    options?: { ticket?: ToastTicket },
  ) => Promise<T | undefined>;
  // Toast ownership for follow-up toasts after runAction returns (runAction.ticket/show).
  toastTicket?: () => ToastTicket;
  showToast?: (ticket: ToastTicket, message: string, isError?: boolean) => void;
  activeTenantID: string;
  // Current tenant|session; lets a result that arrives after a session switch be dropped.
  getScope?: () => string;
  setBroadcastDestinations: React.Dispatch<React.SetStateAction<BroadcastDestination[]>>;
  selectedStream: StreamSession;
  setLiveKitEgress: React.Dispatch<React.SetStateAction<LiveKitEgress[]>>;
  setStudioMedia: React.Dispatch<React.SetStateAction<Artifact[]>>;
  setToast: React.Dispatch<React.SetStateAction<string>>;
  setCommentRelayGrants: React.Dispatch<React.SetStateAction<CommentRelayGrant[]>>;
}

export function createBroadcastActions(context: BroadcastContext) {
  const {
    runAction,
    activeTenantID,
    setBroadcastDestinations,
    selectedStream,
    setLiveKitEgress,
    setStudioMedia,
    setToast,
    setCommentRelayGrants,
  } = context;
  async function createBroadcastDestination(input: CreateBroadcastDestinationInput) {
    await runAction(
      "destination-create",
      "Lưu điểm phát đã mã hóa",
      () => api.createBroadcastDestination(activeTenantID, input),
      (created) => setBroadcastDestinations((current) => [created, ...current]),
    );
  }

  async function deleteBroadcastDestination(destinationID: string) {
    await runAction(
      `destination-delete-${destinationID}`,
      "Vô hiệu hóa điểm phát",
      () => api.deleteBroadcastDestination(activeTenantID, destinationID),
      () =>
        setBroadcastDestinations((current) => current.filter((item) => item.id !== destinationID)),
    );
  }

  async function stopStudioEgress(egressID: string) {
    await runAction(
      `egress-stop-${egressID}`,
      "Dừng đầu ra phát sóng",
      () => api.stopLiveKitEgress(activeTenantID, selectedStream.id, egressID),
      (updated) => {
        setLiveKitEgress((current) =>
          current.map((item) => (item.egress_id === egressID ? updated : item)),
        );
        if (updated.recording_artifact_id) {
          void api
            .listStudioMedia(activeTenantID)
            .then(setStudioMedia)
            .catch(() => undefined);
        }
      },
    );
  }

  async function startStudioRecording() {
    await runAction(
      "studio-recording-start",
      "Bắt đầu ghi hình",
      () => api.startLiveKitRecording(activeTenantID, selectedStream.id),
      (recording) =>
        setLiveKitEgress((current) => [
          recording,
          ...current.filter((item) => item.egress_id !== recording.egress_id),
        ]),
    );
  }

  async function copyOBSBrowserSource() {
    const scope = context.getScope?.();
    const stale = () => context.getScope !== undefined && context.getScope() !== scope;
    const ticket = context.toastTicket?.();
    const say = (message: string) =>
      ticket && context.showToast ? context.showToast(ticket, message) : setToast(message);
    const source = await runAction(
      "obs-browser-source",
      "Tạo nguồn OBS an toàn",
      () => api.createOBSBrowserSource(activeTenantID, selectedStream.id),
      undefined,
      ticket ? { ticket } : undefined,
    );
    // The URL grants view access to session A only: never copy or show it on session B.
    if (!source || stale()) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(source.url);
      if (stale()) return;
      say(`Đã sao chép nguồn OBS ${source.width}×${source.height}. Liên kết hết hạn sau 01 giờ.`);
    } catch {
      if (stale()) return;
      window.prompt(
        "Sao chép URL này vào OBS Browser Source. Không chia sẻ liên kết vì nó chứa quyền xem tạm thời.",
        source.url,
      );
      say(`Nguồn OBS ${source.width}×${source.height} đã sẵn sàng để sao chép.`);
    }
  }

  async function createCommentRelay(
    label: string,
    expiresInMinutes: number,
  ): Promise<CreatedCommentRelayGrant | null> {
    const created = await runAction(
      "comment-relay-create",
      "Tạo mã kết nối bình luận",
      () => api.createCommentRelayGrant(activeTenantID, selectedStream.id, label, expiresInMinutes),
      (result) =>
        setCommentRelayGrants((current) => [
          result.grant,
          ...current.filter((item) => item.id !== result.grant.id),
        ]),
    );
    return created || null;
  }

  async function revokeCommentRelay(grantID: string): Promise<boolean> {
    const revoked = await runAction(
      `comment-relay-revoke-${grantID}`,
      "Thu hồi kết nối bình luận",
      async () => {
        await api.revokeCommentRelayGrant(activeTenantID, selectedStream.id, grantID);
        return true;
      },
      () =>
        setCommentRelayGrants((current) =>
          current.map((item) =>
            item.id === grantID
              ? { ...item, revoked_at: new Date().toISOString(), revoked_by: api.userID }
              : item,
          ),
        ),
    );
    return revoked === true;
  }
  return {
    createBroadcastDestination,
    deleteBroadcastDestination,
    stopStudioEgress,
    startStudioRecording,
    copyOBSBrowserSource,
    createCommentRelay,
    revokeCommentRelay,
  };
}
