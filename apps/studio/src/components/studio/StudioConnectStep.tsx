import {
  Check,
  CircleAlert,
  Eye,
  FileText,
  LoaderCircle,
  Plug,
  Radio,
  Volume2,
} from "lucide-react";
import type { ReactNode } from "react";
import type {
  Artifact,
  PlaybackConfig,
  SessionAssetAttachment,
  SessionAssetRole,
  StudioLiveKitMedia,
  StreamSession,
} from "../../types";
import type { StudioLayoutPatch } from "../../studio/stageEditor";
import {
  BIND_LABEL,
  CONNECT_BUTTON_LABEL,
  CONNECT_PHASES,
  CONNECT_PHASE_LABELS,
  type ConnectPhase,
  type ConnectView,
} from "../../features/studio-actions/connectAvatar";
import { ActionButton } from "../common";
import { PreparationWindowNotice } from "./PreparationWindowNotice";
import { StudioLiveComposition } from "./StudioLiveComposition";

// A ready session that does not go live within this many minutes is stopped by the Runtime.
const READY_WINDOW_MINUTES = 10;

type PhaseState = "done" | "running" | "failed" | "waiting";

// Where the run stands, for the progress list. While a run is active the phase it reported is
// "running" and every earlier one is done; after a failure (or a script left to bind by hand) the
// phase it stopped in is "failed".
function phaseState(
  phase: ConnectPhase,
  view: ConnectView,
  running: boolean,
  connected: boolean,
): PhaseState {
  if (connected) return "done";
  const at = running ? view.phase : (view.failure?.phase ?? (view.bindPending ? "binding" : null));
  if (!at) return "waiting";
  const before = CONNECT_PHASES.indexOf(phase) - CONNECT_PHASES.indexOf(at);
  if (before < 0) return "done";
  if (before > 0) return "waiting";
  return running ? "running" : "failed";
}

// "Lên sóng": connecting the avatar and going live are one page. The connect checklist runs first; once
// the avatar is connected the broadcast composition (editable) and the go-live controls appear on the
// same page.
export function StudioConnectStep({
  stream,
  hostName,
  media,
  mediaLibrary,
  sessionAssets,
  runtimeActive,
  runtimeStartedAt,
  scriptApproved,
  factsChanged,
  catalogReady,
  channelReady,
  voiceProfileName,
  canOperate,
  busyAction,
  connect,
  onConnect,
  onBindByHand,
  onBackToContent,
  onOpenPreview,
  onSave,
  onUpload,
  onAttach,
  onUpdate,
  onDetach,
  goLive,
}: {
  stream: StreamSession;
  hostName: string;
  media: StudioLiveKitMedia;
  mediaLibrary: Artifact[];
  sessionAssets: SessionAssetAttachment[];
  runtimeActive: boolean;
  runtimeStartedAt?: string;
  scriptApproved: boolean;
  factsChanged?: boolean;
  catalogReady: boolean;
  channelReady: boolean;
  voiceProfileName?: string;
  canOperate: boolean;
  busyAction: string | null;
  connect: ConnectView;
  onConnect: () => void;
  onBindByHand: () => void;
  onBackToContent: () => void;
  onOpenPreview: () => void;
  onSave: (input: { studioLayout: StudioLayoutPatch }) => Promise<boolean>;
  onUpload: (file: File) => Promise<Artifact | null>;
  onAttach: (
    artifact: Artifact,
    role: SessionAssetRole,
    playback?: PlaybackConfig,
  ) => Promise<boolean>;
  onUpdate: (attachment: SessionAssetAttachment, playback: PlaybackConfig) => Promise<boolean>;
  onDetach: (attachmentID: string) => Promise<boolean>;
  // The go-live controls (check again / go live / end), shown once the avatar is connected.
  goLive: ReactNode;
}) {
  const running = busyAction === "ai-runtime-start";
  const connected = runtimeActive && catalogReady && stream.status === "ready";
  // Avatar is up but the approved script is not on it (an older session, or the server did not bind in
  // time): the owner binds by hand instead of connecting again.
  const needsBind = runtimeActive && !catalogReady && !running;
  // The avatar runs but the script was refreshed or edited and is not approved yet: binding would fail.
  const needsApproval = (needsBind || Boolean(connect.bindPending)) && !scriptApproved;
  const resuming = stream.status === "preparing" && !running && !needsBind;
  const showPhases = running || connected || connect.failure || connect.bindPending;
  const startBlocked =
    !canOperate || Boolean(busyAction) || !scriptApproved || !channelReady || Boolean(factsChanged);

  return (
    <section className="studio-review-layout" aria-labelledby="studio-connect-title">
      <div className="studio-review-stage studio-stage-minimal">
        {connected ? (
          <StudioLiveComposition
            stream={stream}
            hostName={hostName}
            media={media}
            mediaLibrary={mediaLibrary}
            sessionAssets={sessionAssets}
            canOperate={canOperate}
            busy={Boolean(busyAction)}
            onSave={onSave}
            onUpload={onUpload}
            onAttach={onAttach}
            onUpdate={onUpdate}
            onDetach={onDetach}
          />
        ) : (
          <p className="studio-connect-stage-hint" role="status">
            Khung phát sẽ hiện ở đây ngay khi avatar kết nối xong, đúng như người xem sẽ thấy.
          </p>
        )}
      </div>

      <div className="studio-step-surface studio-review-panel studio-connect-panel">
        <header className="studio-step-heading">
          <span>
            <Plug size={16} /> Bước cuối trước khi lên sóng
          </span>
          <h1 id="studio-connect-title">
            {connected ? "Avatar đã kết nối" : CONNECT_BUTTON_LABEL}
          </h1>
          <p>
            {connected
              ? "Người dẫn AI đã sẵn sàng với kịch bản bạn duyệt. Chỉnh khung hình ở bên cạnh, rồi bấm Phát trực tiếp."
              : scriptApproved
                ? "Kịch bản đã duyệt. Avatar chỉ được kết nối ở bước này, ngay trước khi bạn lên sóng."
                : "Kịch bản chưa được duyệt. Quay lại bước Nội dung để duyệt trước."}
          </p>
        </header>

        <div className="studio-review-checks">
          <ReviewCheck icon={FileText} label="Kịch bản đã duyệt" ready={scriptApproved} />
          <ReviewCheck icon={Radio} label="Kênh phát" ready={channelReady} />
          <ReviewCheck
            icon={Volume2}
            label={
              voiceProfileName
                ? `Người dẫn AI · giọng ${voiceProfileName}`
                : "Người dẫn AI và giọng mặc định"
            }
            ready={runtimeActive}
          />
        </div>

        {showPhases && (
          <ol className="studio-connect-phases" aria-label="Tiến độ kết nối avatar">
            {CONNECT_PHASES.map((phase) => {
              const state = phaseState(phase, connect, running, connected);
              return (
                <li
                  key={phase}
                  className={`is-${state}`}
                  aria-current={state === "running" ? "step" : undefined}
                >
                  <span aria-hidden="true">
                    <PhaseIcon state={state} />
                  </span>
                  <strong>{CONNECT_PHASE_LABELS[phase]}</strong>
                  {state === "running" && <em className="studio-connect-phase-now">Đang chạy…</em>}
                </li>
              );
            })}
          </ol>
        )}

        {running && (
          <p className="merchant-script-next" role="status">
            {connect.phase
              ? `${CONNECT_PHASE_LABELS[connect.phase]}… Thường mất 1–2 phút, đừng đóng trang.`
              : "Đang kết nối avatar… Đừng đóng trang."}
          </p>
        )}

        {factsChanged && !running && (
          <div className="studio-inline-alert compact" role="alert">
            <CircleAlert size={19} />
            <div>
              <strong>Sản phẩm đã thay đổi</strong>
              <p>
                Giá, khuyến mãi, thông tin hoặc danh sách sản phẩm đã đổi, chưa nên lên sóng. Quay
                lại bước Nội dung, bấm “Cập nhật kịch bản” trong khung đỏ rồi duyệt lại
                {runtimeActive ? `, sau đó bấm “${BIND_LABEL}”.` : "."}
              </p>
              <button type="button" className="studio-secondary-button" onClick={onBackToContent}>
                Quay lại bước Nội dung
              </button>
            </div>
          </div>
        )}

        {needsApproval && !running && !factsChanged && (
          <div className="studio-inline-alert compact" role="alert">
            <CircleAlert size={19} />
            <div>
              <strong>Kịch bản mới chưa được duyệt</strong>
              <p>
                {`Avatar vẫn đang chạy. Quay lại bước Nội dung, bấm “Kiểm tra và duyệt”, rồi bấm “${BIND_LABEL}”. Hãy làm sớm, phiên chỉ giữ avatar trong một thời gian ngắn.`}
              </p>
              {runtimeStartedAt && (
                <PreparationWindowNotice
                  startedAt={runtimeStartedAt}
                  windowMinutes={READY_WINDOW_MINUTES}
                  connected
                />
              )}
              <button type="button" className="studio-secondary-button" onClick={onBackToContent}>
                Quay lại bước Nội dung
              </button>
            </div>
          </div>
        )}

        {!connected && !running && !connect.blocked && !connect.failure && !needsApproval && (
          <p className="merchant-script-next" role="status">
            {resuming
              ? "Avatar đang được kết nối. Bấm “Tiếp tục kết nối” để xem tiến độ; hệ thống không kết nối trùng."
              : needsBind
                ? `Avatar đã chạy nhưng kịch bản đã duyệt chưa vào phiên. Bấm “${BIND_LABEL}”.`
                : `Từ lúc kết nối đến khi lên sóng bạn có khoảng ${READY_WINDOW_MINUTES} phút. Hãy kiểm tra xong rồi mới bấm “${CONNECT_BUTTON_LABEL}”.`}
          </p>
        )}

        {connected && runtimeStartedAt && (
          <PreparationWindowNotice
            startedAt={runtimeStartedAt}
            windowMinutes={READY_WINDOW_MINUTES}
            connected
          />
        )}

        {connect.blocked && !factsChanged && (
          <div className="studio-inline-alert compact" role="alert">
            <CircleAlert size={19} />
            <div>
              <strong>
                {connect.blocked.reason === "facts_changed"
                  ? "Sản phẩm đã thay đổi"
                  : "Chưa thể kết nối avatar"}
              </strong>
              <p>{connect.blocked.message}</p>
              {connect.blocked.reason !== "check_failed" && (
                <button type="button" className="studio-secondary-button" onClick={onBackToContent}>
                  Quay lại bước Nội dung
                </button>
              )}
            </div>
          </div>
        )}

        {connect.failure && (
          <div className="studio-inline-alert compact" role="alert">
            <CircleAlert size={19} />
            <div>
              <strong>Dừng ở bước “{CONNECT_PHASE_LABELS[connect.failure.phase]}”</strong>
              <p>{connect.failure.message}</p>
              {connect.failure.phase === "binding" && (
                <button type="button" className="studio-secondary-button" onClick={onBackToContent}>
                  Quay lại bước Nội dung
                </button>
              )}
            </div>
          </div>
        )}

        {connect.bindPending && !needsApproval && (
          <div className="studio-inline-alert compact" role="status">
            <CircleAlert size={19} />
            <div>
              <strong>Kịch bản chưa tự vào phiên</strong>
              <p>
                Avatar đã chạy. Bấm “{BIND_LABEL}” để dùng kịch bản đã duyệt; bạn không phải soạn
                lại.
              </p>
            </div>
          </div>
        )}

        {connected && connect.previewError && (
          <p className="merchant-script-next" role="status">
            Chưa xem thử được hình avatar: {connect.previewError} Bấm “Xem thử hình avatar” để thử
            lại.
          </p>
        )}

        <div className="studio-review-actions">
          {connected ? (
            <>
              <ActionButton
                icon={Eye}
                label="Xem thử hình avatar"
                busy={busyAction === "ai-runtime-preview"}
                onClick={onOpenPreview}
                disabled={Boolean(busyAction)}
                variant="secondary"
              />
            </>
          ) : (
            <button
              type="button"
              className="studio-primary-button"
              onClick={needsBind || connect.bindPending ? onBindByHand : onConnect}
              disabled={
                needsBind || connect.bindPending
                  ? !canOperate || Boolean(busyAction) || !scriptApproved
                  : startBlocked
              }
            >
              {running ? <LoaderCircle className="studio-spin" size={17} /> : <Plug size={17} />}
              {running
                ? "Đang kết nối…"
                : needsBind || connect.bindPending
                  ? BIND_LABEL
                  : connect.failure || connect.blocked?.reason === "check_failed"
                    ? "Thử lại"
                    : resuming
                      ? "Tiếp tục kết nối"
                      : CONNECT_BUTTON_LABEL}
            </button>
          )}
        </div>
        {connected && !factsChanged && goLive}
      </div>
    </section>
  );
}

function PhaseIcon({ state }: { state: PhaseState }) {
  if (state === "done") return <Check size={15} />;
  if (state === "running") return <LoaderCircle className="studio-spin" size={15} />;
  if (state === "failed") return <CircleAlert size={15} />;
  return null;
}

function ReviewCheck({
  icon: Icon,
  label,
  ready,
}: {
  icon: typeof Volume2;
  label: string;
  ready: boolean;
}) {
  return (
    <div className={ready ? "is-ready" : ""}>
      <span>
        <Icon size={19} />
      </span>
      <strong>{label}</strong>
      <span>{ready ? <Check size={17} /> : <span />}</span>
    </div>
  );
}
