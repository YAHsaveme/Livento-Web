import type { TTSVoiceList } from "../types";

/** Trimmed, bounded, and free of control/format characters (they could hide or spoof a voice name). */
const text = (value: unknown, max: number) => {
  if (typeof value !== "string") return null;
  const v = value.trim();
  return v.length > 0 && v.length <= max && !/\p{C}/u.test(v) ? v : null;
};

export const noVoices: TTSVoiceList = { voices: [], available: false };

/** Strict parser: malformed rows are dropped, duplicates by id collapse, at most 200 voices. Ill-formed => unavailable. */
export function parseTTSVoices(value: unknown): TTSVoiceList {
  const body = value as { voices?: unknown; available?: unknown } | null;
  if (!body || body.available !== true || !Array.isArray(body.voices)) return noVoices;
  const seen = new Set<string>();
  const voices: TTSVoiceList["voices"] = [];
  for (const row of body.voices) {
    if (voices.length >= 200) break;
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const id = text(r.id, 120);
    const name = text(r.name, 120);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    const language = text(r.language, 32);
    const gender = text(r.gender, 32);
    voices.push({ id, name, ...(language ? { language } : {}), ...(gender ? { gender } : {}) });
  }
  return { voices, available: voices.length > 0 };
}
