// livekit-client detaches a remote track from its elements before it emits TrackUnsubscribed, so
// `track.detach()` is already empty by then. The page removes its own elements instead, found by the
// track id it stamped on them when it attached them; a left-over element would still be counted as an
// avatar and switch the green-screen key off for the rest of the live.
export const TRACK_SID_ATTRIBUTE = "data-track-sid";

type MediaTrack = {
  kind: string;
  sid?: string;
  attach(): HTMLMediaElement;
  detach(): HTMLMediaElement[];
};
type TrackMounts = { video: HTMLElement | null; audio: HTMLElement | null };

export function attachTrackElement(
  track: MediaTrack,
  trackSid: string,
  participantIdentity: string,
  sourceIndex: number,
  mounts: TrackMounts,
) {
  const mount =
    track.kind === "video" ? mounts.video : track.kind === "audio" ? mounts.audio : null;
  if (!mount) return;
  const element = track.attach();
  element.autoplay = true;
  element.setAttribute(TRACK_SID_ATTRIBUTE, trackSid);
  element.dataset.participantIdentity = participantIdentity;
  element.dataset.sourceIndex = String(sourceIndex);
  if (element instanceof HTMLVideoElement) {
    element.playsInline = true;
    element.className = "livento-output-participant-video";
  }
  mount.appendChild(element);
}

export function detachTrackElements(
  track: MediaTrack,
  trackSid: string | undefined,
  mounts: TrackMounts,
) {
  track.detach().forEach((element) => element.remove());
  const sid = trackSid ?? track.sid;
  if (!sid) return;
  const selector = `[${TRACK_SID_ATTRIBUTE}="${CSS.escape(sid)}"]`;
  for (const mount of [mounts.video, mounts.audio]) {
    mount?.querySelectorAll(selector).forEach((element) => element.remove());
  }
}
