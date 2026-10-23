import type {
  Artifact,
  ConnectionMode,
  ModerationSeverity,
  ModerationStatus,
  Platform,
  RuleEvaluationResult,
  StreamStatus,
} from "./types";

const streamStatusLabels: Record<StreamStatus, string> = {
  draft: "Bản nháp",
  scheduled: "Đã lên lịch",
  preparing: "Đang chuẩn bị",
  ready: "Sẵn sàng",
  live: "Đang live",
  paused: "Tạm dừng",
  ending: "Đang kết thúc",
  ended: "Đã kết thúc",
  canceled: "Đã hủy",
  failed: "Không thể bắt đầu",
};

const severityLabels: Record<ModerationSeverity, string> = {
  low: "Thấp",
  medium: "Trung bình",
  high: "Cao",
  critical: "Khẩn cấp",
};

const moderationStatusLabels: Record<ModerationStatus, string> = {
  pending: "Chờ xử lý",
  in_review: "Đang duyệt",
  approved: "Đã duyệt",
  rejected: "Đã từ chối",
  blocked: "Đã chặn",
  escalated: "Đã chuyển cấp",
  resolved: "Đã xử lý",
  cancelled: "Đã hủy",
};

const platformLabels: Record<Platform, string> = {
  tiktok: "TikTok",
  tiktok_shop: "TikTok Shop",
  facebook: "Facebook",
  youtube: "YouTube",
  instagram: "Instagram",
  twitch: "Twitch",
  shopee: "Shopee Live",
  lazada: "Lazada Live",
  zalo: "Hotline",
  x: "X",
  linkedin: "LinkedIn Live",
  kick: "Kick",
  api: "Kết nối riêng",
  simulator: "Mô phỏng",
  custom: "Nền tảng riêng",
};

const connectionLabels: Record<ConnectionMode, string> = {
  checking: "Đang kiểm tra",
  connected: "Đã kết nối",
  mock: "Chế độ xem thử",
  error: "Chưa thể kết nối",
};

const configStatusLabels: Record<string, string> = {
  draft: "Bản nháp",
  approved: "Đã duyệt",
  active: "Đang dùng",
  archived: "Lưu trữ",
};

const actionLabels: Record<RuleEvaluationResult["action"], string> = {
  allow: "Cho phép",
  review: "Cần duyệt",
  block: "Chặn",
  escalate: "Chuyển cấp",
};

const artifactTypeLabels: Record<Artifact["type"], string> = {
  text: "Văn bản",
  audio: "Âm thanh",
  frame: "Khung hình",
  image: "Hình ảnh",
  video: "Video",
  thumbnail: "Ảnh bìa",
};

const artifactStatusLabels: Record<Artifact["status"], string> = {
  pending: "Đang tạo",
  ready: "Sẵn sàng",
  failed: "Lỗi",
  archived: "Lưu trữ",
};

const roleLabels: Record<string, string> = {
  content: "Nội dung",
  operator: "Điều phối",
  moderator: "Kiểm duyệt",
  viewer: "Chỉ xem",
  owner: "Chủ sở hữu",
  admin: "Quản trị",
  member: "Thành viên",
};

const sourceLabels: Record<string, string> = {
  frontend: "Giao diện",
  "ai-host": "Người dẫn AI",
  "platform-connector": "Kết nối nền tảng",
  moderation: "Kiểm duyệt",
  "stream-service": "Phiên livestream",
};

export function streamStatusLabel(status: StreamStatus) {
  return streamStatusLabels[status] ?? status;
}

export function severityLabel(severity: ModerationSeverity) {
  return severityLabels[severity] ?? severity;
}

export function moderationStatusLabel(status: ModerationStatus) {
  return moderationStatusLabels[status] ?? status;
}

export function platformLabel(platform: Platform) {
  return platformLabels[platform] ?? platform;
}

export function connectionLabel(connection: ConnectionMode) {
  return connectionLabels[connection] ?? connection;
}

export function configStatusLabel(status: string) {
  return configStatusLabels[status] ?? status;
}

export function moderationActionLabel(action: RuleEvaluationResult["action"]) {
  return actionLabels[action] ?? action;
}

export function artifactTypeLabel(type: Artifact["type"]) {
  return artifactTypeLabels[type] ?? type;
}

export function artifactStatusLabel(status: Artifact["status"]) {
  return artifactStatusLabels[status] ?? status;
}

export function roleLabel(role: string) {
  return roleLabels[role] ?? role;
}

export function activitySourceLabel(source: string) {
  return sourceLabels[source] ?? source;
}

const streamActionLabels: Record<string, string> = {
  schedule: "lên lịch",
  start: "bắt đầu chuẩn bị",
  ready: "đánh dấu sẵn sàng",
  "go-live": "phát trực tiếp",
  pause: "tạm dừng",
  resume: "tiếp tục",
  stop: "yêu cầu dừng",
  complete: "hoàn tất",
  cancel: "hủy phiên",
  fail: "đánh dấu lỗi",
  "emergency-stop": "dừng khẩn cấp",
};

export function streamActionLabel(action: string) {
  return streamActionLabels[action] ?? action;
}
