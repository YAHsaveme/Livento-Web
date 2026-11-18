import type { StreamSession, StreamStatus } from "../../types.ts";
import type { StudioStepIndex } from "../../components/studio/StudioExperienceTypes.ts";

// Business statuses in which the API still lets a script be created, regenerated or edited. Ended,
// canceled, failed and ending streams never go live again.
const AUTHORABLE_STATUSES: StreamStatus[] = [
  "draft",
  "scheduled",
  "preparing",
  "ready",
  "live",
  "paused",
];

export const isScriptAuthorable = (status: StreamStatus) => AUTHORABLE_STATUSES.includes(status);

// One KOL presents a session. An older multi-KOL draft collapses to its first KOL so it can be saved again;
// a session already preparing or live keeps its cast untouched (it cannot change anyway).
function soleKolWhileEditable(stream: StreamSession, ids: string[]) {
  return ["draft", "scheduled"].includes(stream.status) ? ids.slice(0, 1) : ids;
}

export function castFromStream(stream: StreamSession, fallbackHostID: string) {
  if (Array.isArray(stream.cast) && stream.cast.length > 0) {
    const ids = [...stream.cast]
      .sort((left, right) => left.position - right.position)
      .map((member) => member.ai_host_id)
      .filter((id) => id.trim().length > 0);
    if (ids.length > 0) return soleKolWhileEditable(stream, [...new Set(ids)]);
  }
  const value = stream.metadata?.ai_host_ids;
  if (Array.isArray(value)) {
    const ids = value.filter(
      (item): item is string => typeof item === "string" && item.trim().length > 0,
    );
    if (ids.length > 0) return soleKolWhileEditable(stream, [...new Set(ids)]);
  }
  return fallbackHostID ? [fallbackHostID] : [];
}

// Script-first: a Facebook session has its Page chosen when it is created; the Live itself is created
// when the avatar connects. Before that, "channel ready" means "a Page is chosen".
export function channelIsReady(
  stream: StreamSession,
  destinationIDs: string[],
  scriptFirst: boolean,
): boolean {
  if (stream.platform !== "facebook") return destinationIDs.length > 0;
  return scriptFirst ? Boolean(stream.platform_connection_id) : Boolean(stream.external_session_id);
}

// Script-first Facebook: the Page is chosen together with the session and the Live is created when
// the avatar connects, so no "Kênh phát" screen sits between the content and the connect step.
// Other platforms still pick their destination there.
export const channelStepHidden = (stream: StreamSession, scriptFirst: boolean) =>
  scriptFirst && stream.platform === "facebook";

export interface StepInput {
  stream: StreamSession;
  scriptFirst: boolean;
  scriptApproved: boolean;
  channelReady: boolean;
  // Only the old order (avatar first) looks at these two.
  runtimeActive: boolean;
  catalogReady: boolean;
}

// Script-first has four steps: connecting the avatar and going live share the last page ("Lên sóng").
export const SCRIPT_FIRST_LAST_STEP: StudioStepIndex = 3;

export function initialStep({
  stream,
  scriptFirst,
  scriptApproved,
  channelReady,
  runtimeActive,
  catalogReady,
}: StepInput): StudioStepIndex {
  const lastStep = scriptFirst ? SCRIPT_FIRST_LAST_STEP : 4;
  if (stream.status === "live" || stream.status === "paused" || stream.status === "ending")
    return lastStep;
  if (castFromStream(stream, "").length === 0) return 0;
  if (scriptFirst) {
    // The server only reaches "ready" after the script, channel and avatar all passed its checks.
    if (stream.status === "ready") return lastStep;
    // A session with no Page cannot go on: the first step says so.
    if (channelStepHidden(stream, true) && !channelReady) return 0;
    if (!scriptApproved) return 1;
    return channelReady ? lastStep : 2;
  }
  if (!runtimeActive || !catalogReady) return 1;
  if (!channelReady) return 2;
  if (stream.status === "ready") return 4;
  return 3;
}
