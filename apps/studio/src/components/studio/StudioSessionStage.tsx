import type { SessionAssetAttachment, StudioLiveKitMedia, StreamSession } from "../../types";
import { greenParadiseCampaign } from "../../studio/greenParadiseCampaign";
import { CampaignBroadcastStage } from "./CampaignBroadcastStage";
import { LiveKitStage } from "./LiveKitStage";
import { readStudioCanvasFormat, studioCanvasClass } from "../../studio/studioComposition";

const vinhTienCampaign = {
  ...greenParadiseCampaign,
  projectName: "Vĩnh Tiên – Vinhomes Green Paradise",
  campaignTitle: "Giới thiệu dự án Vĩnh Tiên",
  language: "Tiếng Việt",
  estimatedDuration: "1 phút 5 giây",
  cues: greenParadiseCampaign.cues.map((cue, index) => ({
    ...cue,
    title:
      [
        "Mở đầu câu chuyện",
        "Giới thiệu dự án",
        "Phân tích cơ hội",
        "Thông tin tư vấn",
        "Kêu gọi hành động",
        "Hai người dẫn kết phiên",
      ][index] || `Phần ${index + 1}`,
  })),
};

// A demo campaign (matched by title) with no pictures attached keeps its scripted stage.
export function isCampaignDemoSession(
  stream: Pick<StreamSession, "title" | "description">,
  sessionAssets: readonly SessionAssetAttachment[],
) {
  return (
    sessionAssets.length === 0 &&
    /vinh\s*ti[eê]n|vinhomes|green paradise/i.test(`${stream.title} ${stream.description || ""}`)
  );
}

export function StudioSessionStage({
  stream,
  hostName,
  media,
  sessionAssets,
  isLiveAvatarActive,
  isBroadcasting,
  canOperate,
  onNarrate,
  onInterrupt,
}: {
  stream: StreamSession;
  hostName: string;
  media: StudioLiveKitMedia;
  sessionAssets: SessionAssetAttachment[];
  isLiveAvatarActive: boolean;
  isBroadcasting: boolean;
  canOperate: boolean;
  onNarrate: (text: string) => void;
  onInterrupt: () => void;
}) {
  const canvasClass = studioCanvasClass(readStudioCanvasFormat(stream.metadata));

  if (isCampaignDemoSession(stream, sessionAssets)) {
    return (
      <CampaignBroadcastStage
        campaign={vinhTienCampaign}
        media={media}
        isLive={stream.status === "live"}
        isBroadcasting={isBroadcasting}
        liveAvatarActive={isLiveAvatarActive}
        canOperate={canOperate}
        onNarrate={onNarrate}
        onInterrupt={onInterrupt}
      />
    );
  }

  return (
    <div className={`studio-session-stage ${canvasClass}`}>
      <LiveKitStage
        media={media}
        hostName={hostName}
        streamTitle={stream.title}
        isLive={stream.status === "live"}
        sessionAssets={sessionAssets}
      />
    </div>
  );
}
