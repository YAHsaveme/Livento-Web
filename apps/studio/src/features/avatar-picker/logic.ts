import type { AvatarCatalogItem, StreamCastMember, TTSVoice } from "../../types";
import type { AvatarProviderID } from "../avatar-connections/types";

/** Display names for the badge (type-only imports keep this file loadable by node:test). */
export const PROVIDER_NAME: Record<AvatarProviderID, string> = {
  lemonslice: "LemonSlice",
  simli: "Simli",
  beyondpresence: "Beyond Presence",
  tavus: "Tavus",
  anam: "Anam",
  runway: "Runway",
};

/** Badge text for a workspace's own (BYOK) avatar; null for platform avatars. */
export function customAvatarLabel(item: AvatarCatalogItem, byokAllowed?: boolean): string | null {
  if (!(item.custom === true && item.provider)) return null;
  const label = `Avatar riêng · ${PROVIDER_NAME[item.provider]}`;
  return byokAllowed === false ? `${label} · Cần gói trả phí` : label;
}

export interface AvatarChoice {
  avatar_catalog_id: string;
  voice_id: string;
}

export type AvatarChoices = Record<string, AvatarChoice>;

export function choiceFromAvatar(item: AvatarCatalogItem): AvatarChoice {
  return { avatar_catalog_id: item.id, voice_id: item.suggested_voice_id ?? "" };
}

/** New avatar for a host: its suggested voice, or the voice the merchant already chose when `keepVoice` is set. */
export function choiceForAvatar(item: AvatarCatalogItem, keepVoice?: string): AvatarChoice {
  const choice = choiceFromAvatar(item);
  return keepVoice === undefined ? choice : { ...choice, voice_id: keepVoice };
}

/** Changing the look of a host whose voice was customised needs a question first. */
export function needsVoiceQuestion(
  current: AvatarChoice | undefined,
  currentAvatar: AvatarCatalogItem | undefined,
  next: AvatarCatalogItem,
): boolean {
  const voice = current?.voice_id ?? "";
  return (
    Boolean(voice) &&
    voice !== (currentAvatar?.suggested_voice_id ?? "") &&
    Boolean(next.suggested_voice_id) &&
    next.suggested_voice_id !== voice
  );
}

/** The merchant overrides the voice of a choice; picking another avatar resets it via choiceFromAvatar. */
export function withVoice(choice: AvatarChoice, voiceID: string): AvatarChoice {
  return { ...choice, voice_id: voiceID };
}

export interface VoiceOption {
  id: string;
  label: string;
}

export const defaultVoiceLabel = "Giọng mặc định của người dẫn";

/** The name of a suggested voice, or null when the list does not know it (an internal id is not shown to a shop owner). */
export function suggestedVoiceName(id: string | undefined, voices: TTSVoice[]): string | null {
  return (id && voices.find((voice) => voice.id === id)?.name) || null;
}

/** When the voice list is missing: the voice in use described by where it came from, never by its id. */
export function voiceInUseLabel(id: string, suggestedID: string | undefined): string {
  if (!id) return defaultVoiceLabel;
  return id === suggestedID ? "giọng gợi ý của diện mạo" : "giọng bạn đã chọn trước đó";
}

/** The voice in the host summary, as a whole phrase: its name, else where it came from, never its id. */
export function voiceSummaryLabel(
  id: string,
  voices: TTSVoice[],
  suggestedID: string | undefined,
): string {
  if (!id) return defaultVoiceLabel;
  const name = suggestedVoiceName(id, voices);
  if (name) return /^giọng/i.test(name) ? name : `Giọng ${name}`;
  return id === suggestedID ? "Giọng gợi ý của diện mạo" : "Giọng bạn đã chọn trước đó";
}

/** A voice as the shop owner reads it: its name, its id if the list does not know it, the default when none is set. */
export function voiceLabel(id: string, voices: TTSVoice[]): string {
  return id ? (suggestedVoiceName(id, voices) ?? id) : defaultVoiceLabel;
}

/**
 * Select options. The first one ("") clears the per-session voice so the cast omits voice_id and the API falls back
 * (KOL config voice, then the avatar's suggestion). A current voice missing from the list stays selectable.
 */
export function voiceOptions(voices: TTSVoice[], current: string): VoiceOption[] {
  const options = voices.map((voice) => ({ id: voice.id, label: voice.name }));
  if (current && !voices.some((voice) => voice.id === current))
    options.unshift({ id: current, label: `${current} (đang dùng)` });
  options.unshift({ id: "", label: defaultVoiceLabel });
  return options;
}

/** The pre-selected avatar: the first one the workspace may use, so a session always shows an explicit choice. */
export function defaultAvatar(catalog: AvatarCatalogItem[]): AvatarCatalogItem | undefined {
  return catalog.find((item) => item.eligible);
}

/**
 * Picks for the selected hosts. An explicit pick wins; the others get the first usable avatar nobody else in the cast
 * uses, because two differently named KOLs must not look like the same presenter. No catalog means no override.
 */
export function effectiveChoices(
  hostIDs: string[],
  picked: AvatarChoices,
  catalog: AvatarCatalogItem[],
): AvatarChoices {
  const out: AvatarChoices = {};
  const used = new Set<string>();
  for (const hostID of hostIDs) {
    if (picked[hostID]) {
      out[hostID] = picked[hostID];
      used.add(picked[hostID].avatar_catalog_id);
    }
  }
  for (const hostID of hostIDs) {
    if (out[hostID]) continue;
    const next = catalog.find((item) => item.eligible && !used.has(item.id));
    if (!next) continue;
    out[hostID] = choiceFromAvatar(next);
    used.add(next.id);
  }
  return out;
}

/** Avatars already used by another selected KOL, for the picker of `hostID`: avatar id -> that host's id. */
export function takenByOthers(hostID: string, choices: AvatarChoices): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [other, choice] of Object.entries(choices))
    if (other !== hostID) out[choice.avatar_catalog_id] = other;
  return out;
}

/**
 * Why the continue button of the host step is off, when the shop owner can do something about it.
 * Null when nothing blocks, and also when another message on the page already explains it (no host
 * profile at all, the look catalog still loading or failed, a save in progress).
 */
export function continueBlockedReason(input: {
  canOperate: boolean;
  busy: boolean;
  hostCount: number;
  /** Hosts with an active configuration, the only ones that can be chosen. */
  readyHostCount: number;
  selectedCount: number;
  catalogReady: boolean;
  allHaveDistinctAvatar: boolean;
}): string | null {
  if (input.hostCount === 0 || input.busy || !input.catalogReady) return null;
  if (!input.canOperate) {
    return "Hiện chưa lưu được ở bước này: tài khoản chưa đủ quyền hoặc phiên chưa sẵn sàng.";
  }
  if (input.selectedCount === 0) {
    return input.readyHostCount > 0
      ? "Chọn một người dẫn ở trên để tiếp tục."
      : "Chưa có người dẫn nào sẵn sàng. Hãy hoàn tất cấu hình ở mục Người dẫn AI.";
  }
  if (!input.allHaveDistinctAvatar) return "Chọn diện mạo cho người dẫn để tiếp tục.";
  return null;
}

/** The thumbnail of the look a host was given in the session cast, for drawing it on the stage before the live video exists. */
export function hostPreviewImage(
  cast: StreamCastMember[] | undefined,
  hostID: string,
  catalog: AvatarCatalogItem[],
): string | undefined {
  const lookID = cast?.find((member) => member.ai_host_id === hostID)?.avatar_catalog_id;
  return lookID ? catalog.find((item) => item.id === lookID)?.thumbnail_url : undefined;
}

/** Every selected KOL has its own avatar; otherwise the session cannot be created from this step. */
export function castHasDistinctAvatars(hostIDs: string[], choices: AvatarChoices): boolean {
  const ids = hostIDs.map((hostID) => choices[hostID]?.avatar_catalog_id ?? "");
  return ids.every(Boolean) && new Set(ids).size === ids.length;
}

/** Existing session: what each cast member already uses, so editing the step starts from the saved choice. */
export function choicesFromCast(cast: StreamCastMember[] | undefined): AvatarChoices {
  const out: AvatarChoices = {};
  for (const member of cast ?? []) {
    if (member.avatar_catalog_id)
      out[member.ai_host_id] = {
        avatar_catalog_id: member.avatar_catalog_id,
        voice_id: member.voice_id ?? "",
      };
  }
  return out;
}

/** Cast members carrying the merchant's choices (a host without a choice keeps the host-config fallback). */
export function withAvatarChoices(
  members: StreamCastMember[],
  choices: AvatarChoices,
): StreamCastMember[] {
  return members.map((member) => {
    const choice = choices[member.ai_host_id];
    if (!choice) return member;
    return {
      ...member,
      avatar_catalog_id: choice.avatar_catalog_id,
      ...(choice.voice_id ? { voice_id: choice.voice_id } : {}),
    };
  });
}

/** True when the saved cast already matches host order and choices, so nothing needs saving. */
export function sameCastChoices(
  cast: StreamCastMember[] | undefined,
  hostIDs: string[],
  choices: AvatarChoices,
): boolean {
  const existing = cast ?? [];
  return (
    existing.length === hostIDs.length &&
    existing.every((member, index) => {
      const choice = choices[member.ai_host_id];
      return (
        member.ai_host_id === hostIDs[index] &&
        (member.avatar_catalog_id ?? "") === (choice?.avatar_catalog_id ?? "") &&
        (member.voice_id ?? "") === (choice?.voice_id ?? "")
      );
    })
  );
}

/** Roving-focus target for a radio group: arrow keys skip locked cards, Home/End jump to the ends. */
export function nextAvatarIndex(
  items: AvatarCatalogItem[],
  from: number,
  key: string,
): number | null {
  const enabled = items.map((item, index) => (item.eligible ? index : -1)).filter((i) => i >= 0);
  if (enabled.length === 0) return null;
  if (key === "Home") return enabled[0];
  if (key === "End") return enabled[enabled.length - 1];
  const forward = key === "ArrowRight" || key === "ArrowDown";
  const backward = key === "ArrowLeft" || key === "ArrowUp";
  if (!forward && !backward) return null;
  const position = enabled.indexOf(from);
  const next = position < 0 ? 0 : (position + (forward ? 1 : -1) + enabled.length) % enabled.length;
  return enabled[next];
}

export const lockedReasonText: Record<string, string> = {
  plan_required: "Cần nâng cấp gói để dùng diện mạo này",
};
