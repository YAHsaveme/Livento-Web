import type { AvatarProviderID } from "../features/avatar-connections/types";
import type { AvatarCatalogItem } from "../types";

// Same ids as adapter PROVIDER_IDS (a test pins it); no value import so node:test can load this.
const PROVIDER_IDS: readonly AvatarProviderID[] = [
  "lemonslice",
  "simli",
  "bithuman",
  "beyondpresence",
  "tavus",
  "anam",
  "runway",
];

const text = (value: unknown, max: number) =>
  typeof value === "string" && value.length > 0 && value.length <= max ? value : null;

/** Keeps only well-formed rows; a malformed row is dropped rather than shown half-broken. */
export function parseAvatarCatalog(value: unknown): AvatarCatalogItem[] {
  const rows = (value as { avatars?: unknown } | null)?.avatars;
  if (!Array.isArray(rows)) return [];
  const out: AvatarCatalogItem[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const id = text(r.id, 64);
    const slug = text(r.slug, 80);
    const name = text(r.display_name, 120);
    const gender = text(r.gender, 32);
    const language = text(r.language, 32);
    const sample = text(r.sample_line, 1000);
    if (!id || !slug || !name || !gender || !language || !sample) continue;
    if (r.tier !== "standard" && r.tier !== "premium") continue;
    if (typeof r.eligible !== "boolean") continue;
    const thumbnail = typeof r.thumbnail_url === "string" ? r.thumbnail_url : "";
    const byok =
      r.custom === true &&
      typeof r.provider === "string" &&
      (PROVIDER_IDS as readonly string[]).includes(r.provider)
        ? ({ custom: true, provider: r.provider as AvatarProviderID } as const)
        : null;
    out.push({
      id,
      slug,
      display_name: name,
      gender,
      language,
      sample_line: sample,
      tier: r.tier,
      eligible: r.eligible,
      // Only an https thumbnail is ever rendered as an image.
      ...(thumbnail.startsWith("https://") ? { thumbnail_url: thumbnail } : {}),
      ...(typeof r.suggested_voice_id === "string" && r.suggested_voice_id
        ? { suggested_voice_id: r.suggested_voice_id }
        : {}),
      ...(typeof r.locked_reason === "string" && r.locked_reason
        ? { locked_reason: r.locked_reason }
        : {}),
      ...(byok ?? {}),
    });
  }
  return out;
}
