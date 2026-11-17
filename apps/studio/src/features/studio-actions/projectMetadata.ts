import { mergeStudioLayout, type StudioLayoutPatch } from "../../studio/stageEditor.ts";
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
