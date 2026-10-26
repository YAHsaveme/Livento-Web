export const defaultPreviewLine =
  "Xin chào mọi người, mình là người dẫn của buổi live hôm nay. Rất vui được giới thiệu sản phẩm cho mọi người.";

const MAX_PREVIEW_CHARS = 300;

/** The line a voice reads when previewed: the host's sample line when it fits, else a neutral greeting. */
export function previewLine(sampleLine?: string | null): string {
  const line = (sampleLine ?? "").replace(/\s+/g, " ").trim();
  return line && line.length <= MAX_PREVIEW_CHARS ? line : defaultPreviewLine;
}

/** What the shop sees when a preview fails; 429 means another preview is running or the minute limit is reached. */
export function previewErrorText(status?: number): string {
  if (status === 429) return "Đang bận, thử lại sau vài giây.";
  if (status === 503) return "Chưa nghe thử được lúc này.";
  return "Không nghe thử được. Thử lại sau.";
}
