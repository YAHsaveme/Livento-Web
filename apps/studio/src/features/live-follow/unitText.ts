import type { MerchantPreparation } from "../../types";

// A unit is one blank-line separated paragraph of the approved spoken text (the Runtime
// splitter: non-empty, stripped paragraphs). The Runtime sends only sha256(unit), so the text is
// shown only when it hashes to exactly that value: otherwise nothing is shown.
export function splitUnits(text: string): string[] {
  return text
    .split(/\r?\n[ \t\r]*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export async function sha256Hex(text: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export interface UnitRef {
  productId: string;
  unitIndex: number;
  sha: string;
  versionId: string;
}

// The approved text of the bound version, or null when the preparation does not hold that exact
// approved version (e.g. a newer draft) or the paragraph does not match the Runtime's hash.
export async function verifiedUnitText(
  preparation: MerchantPreparation,
  unit: UnitRef,
): Promise<string | null> {
  const item = preparation.items?.[unit.productId];
  const version = item?.current_version;
  if (!item || !version || item.approved_version_id !== unit.versionId) return null;
  if (version.id !== unit.versionId || typeof version.spoken_text !== "string") return null;
  const paragraph = splitUnits(version.spoken_text)[unit.unitIndex];
  if (!paragraph) return null;
  const digest = await sha256Hex(paragraph);
  return digest && digest === unit.sha.toLowerCase() ? paragraph : null;
}
