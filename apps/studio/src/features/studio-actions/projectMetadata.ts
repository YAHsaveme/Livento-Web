import { mergeStudioLayout, type StudioLayoutPatch } from "../../studio/stageEditor.ts";
import type { StreamStatus } from "../../types.ts";
import type { StudioCanvasFormat } from "../../studio/studioComposition.ts";

// The metadata a "Lưu phiên" call sends. The API replaces the whole object, so it always starts
// from the session's current metadata. A save that only moves the avatar or the order card leaves
// the voice and the saved-at stamp alone; any other save refreshes them as before.
export function buildSavedMetadata(
  base: Record<string, unknown>,
  input: {
    title?: string;
    script?: string;
    canvasFormat?: StudioCanvasFormat;
    studioLayout?: StudioLayoutPatch;
  },
  voiceProfileID: string,
  savedAt: string,
): Record<string, unknown> {
  const { studioLayout, ...project } = input;
  const layoutOnly = studioLayout !== undefined && Object.keys(project).length === 0;
  const metadata = layoutOnly
    ? base
    : {
        ...base,
        ...(project.script !== undefined ? { studio_script: project.script } : {}),
        ...(project.canvasFormat !== undefined
          ? { studio_canvas_format: project.canvasFormat, studio_auto_layout: true }
          : {}),
        studio_tts_voice_profile_id: voiceProfileID || null,
        studio_project_saved_at: savedAt,
      };
  return studioLayout ? mergeStudioLayout(metadata, studioLayout) : metadata;
}

// Past draft/scheduled the server merges the single key `studio_layout` and ignores the rest, so a
// layout-only save sends just that key: a metadata change made server-side since the last poll is
// never overwritten. A fully cleared layout is sent as {} (the key to clear, not to omit).
export const isStudioLayoutMergeStatus = (status: StreamStatus) =>
  ["preparing", "ready", "live", "paused"].includes(status);

export function buildLayoutOnlyMetadata(
  base: Record<string, unknown>,
  studioLayout: StudioLayoutPatch,
): { studio_layout: Record<string, unknown> } {
  const merged = mergeStudioLayout(base, studioLayout).studio_layout;
  return { studio_layout: (merged as Record<string, unknown> | undefined) ?? {} };
}
