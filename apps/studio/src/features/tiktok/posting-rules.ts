import type { Artifact } from "../../types";
import type { TikTokCreatorInfo, TikTokVideoDraft, TikTokVideoPost } from "./types";

export const initialVideoDraft: TikTokVideoDraft = {
  title: "",
  privacy: "",
  allowComment: false,
  allowDuet: false,
  allowStitch: false,
  commercial: false,
  ownBrand: false,
  paidPartnership: false,
  aiGenerated: false,
  consent: false,
};

export const privacyLabels: Record<string, string> = {
  PUBLIC_TO_EVERYONE: "Mọi người",
  MUTUAL_FOLLOW_FRIENDS: "Bạn bè",
  FOLLOWER_OF_CREATOR: "Người theo dõi",
  SELF_ONLY: "Chỉ mình tôi",
};

export function isHTTPSMediaURL(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function videoPostProblem(
  draft: TikTokVideoDraft,
  creator: TikTokCreatorInfo,
  video: Artifact | undefined,
  tenantID: string,
  duration: number | null,
): string {
  if (!video || video.tenant_id !== tenantID || video.type !== "video" || video.status !== "ready")
    return "Chọn một video sẵn sàng trong thư viện của doanh nghiệp.";
  if (!isHTTPSMediaURL(video.url))
    return "Video chưa có đường dẫn tải an toàn. Hãy tải lại thư viện hoặc liên hệ đội LIVENTO.";
  if (duration === null || !Number.isFinite(duration) || duration <= 0)
    return "Chờ bản xem trước tải xong để kiểm tra thời lượng.";
  if (creator.max_video_post_duration_sec <= 0 || duration > creator.max_video_post_duration_sec)
    return `Video vượt giới hạn ${creator.max_video_post_duration_sec} giây của tài khoản này.`;
  if (!draft.privacy || !creator.privacy_level_options.includes(draft.privacy))
    return "Chọn người được xem bài đăng.";
  if (draft.title.length > 2200) return "Mô tả vượt giới hạn 2.200 ký tự của TikTok.";
  if (
    (creator.comment_disabled && draft.allowComment) ||
    (creator.duet_disabled && draft.allowDuet) ||
    (creator.stitch_disabled && draft.allowStitch)
  )
    return "Quyền tương tác của tài khoản đã thay đổi. Hãy tải lại thông tin tài khoản.";
  if (draft.commercial && !draft.ownBrand && !draft.paidPartnership)
    return "Chọn thương hiệu của bạn, đối tác được quảng bá, hoặc cả hai.";
  if (draft.commercial && draft.paidPartnership && draft.privacy === "SELF_ONLY")
    return "Nội dung hợp tác trả phí không thể đặt ở chế độ chỉ mình tôi.";
  if (!draft.consent) return "Xem trước video và xác nhận trước khi đăng.";
  return "";
}

export function videoPostRequest(draft: TikTokVideoDraft, videoURL: string): TikTokVideoPost {
  return {
    post_info: {
      title: draft.title,
      privacy_level: draft.privacy,
      disable_comment: !draft.allowComment,
      disable_duet: !draft.allowDuet,
      disable_stitch: !draft.allowStitch,
      brand_content_toggle: draft.commercial && draft.paidPartnership,
      brand_organic_toggle: draft.commercial && draft.ownBrand,
      is_aigc: draft.aiGenerated,
    },
    source_info: { source: "PULL_FROM_URL", video_url: videoURL },
  };
}

export function isFinalPostStatus(status: string) {
  return ["PUBLISH_COMPLETE", "FAILED", "SEND_TO_USER_INBOX"].includes(status);
}
export function postStatusLabel(status: string) {
  return (
    (
      {
        SUBMITTING: "Đang gửi yêu cầu",
        OUTCOME_UNKNOWN: "Chưa xác định kết quả gửi",
        PROCESSING_DOWNLOAD: "TikTok đang nhận video",
        PROCESSING_UPLOAD: "TikTok đang nhận video",
        PUBLISH_COMPLETE: "TikTok đã hoàn tất xử lý",
        FAILED: "TikTok chưa thể đăng video",
        SEND_TO_USER_INBOX: "Cần hoàn tất trong ứng dụng TikTok",
      } as Record<string, string>
    )[status] || "TikTok đang xử lý"
  );
}
