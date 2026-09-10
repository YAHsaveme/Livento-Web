export type StudioCanvasFormat = "portrait" | "landscape" | "square";

export const studioCanvasFormats: Array<{
  id: StudioCanvasFormat;
  label: string;
  detail: string;
  aspectRatio: string;
}> = [
  { id: "portrait", label: "Dọc", detail: "TikTok, Reels, Shorts", aspectRatio: "9 / 16" },
  { id: "landscape", label: "Ngang", detail: "YouTube, Facebook", aspectRatio: "16 / 9" },
  { id: "square", label: "Vuông", detail: "Bảng tin mạng xã hội", aspectRatio: "1 / 1" },
];

export function readStudioCanvasFormat(metadata?: Record<string, unknown>): StudioCanvasFormat {
  const value = metadata?.studio_canvas_format;
  return value === "landscape" || value === "square" || value === "portrait" ? value : "portrait";
}

export function studioCanvasClass(format: StudioCanvasFormat) {
  return `studio-canvas-${format}`;
}

export function studioCastClass(castCount: number, hasProjectVideo: boolean) {
  const safeCount = Math.max(1, Math.min(4, Math.floor(castCount) || 1));
  return `${hasProjectVideo ? "has-project-video" : "is-host-focus"} studio-cast-count-${safeCount}`;
}
