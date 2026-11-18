// A product's script is a list of short parts that KOL AI speaks in order. The saved text is the parts
// separated by a blank line, so the same text always splits back into the same parts.

export function splitParts(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function joinParts(parts: string[]): string {
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n\n");
}

export interface ScriptBlock {
  text: string;
  segmentIndex?: number;
  // Opaque server id: identity that survives renumbering. Key: a part the owner added.
  partId?: string;
  key?: string;
  recovered?: boolean;
}

interface SourcePart {
  segment_index: number;
  display_text: string;
  part_id?: string;
}

// Keep an AI segment intact, including its paragraph breaks. Identity travels with a block
// when it is edited or moved, so rewriting never targets a neighbour by its screen position.
export function scriptBlocks(text: string, source: SourcePart[]): ScriptBlock[] {
  if (
    source.length &&
    joinParts(source.flatMap((part) => splitParts(part.display_text))) ===
      joinParts(splitParts(text))
  )
    return source.map((part) => ({
      text: part.display_text,
      segmentIndex: part.segment_index,
      ...(part.part_id ? { partId: part.part_id } : {}),
    }));
  return splitParts(text).map((text) => (source.length ? { text, recovered: true } : { text }));
}

// Pasting a script that has blank lines between paragraphs fills the boxes one paragraph each: the
// first goes in at the cursor, the rest become new parts right below. Returns null when the paste
// is a single paragraph, so the browser's normal paste applies.
export function pasteIntoBlocks(
  blocks: ScriptBlock[],
  index: number,
  selection: { start: number; end: number },
  pasted: string,
  newKey: () => string,
): { blocks: ScriptBlock[]; focusIndex: number } | null {
  const paragraphs = pasted
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const current = blocks[index];
  if (paragraphs.length < 2 || !current) return null;
  const before = current.text.slice(0, selection.start);
  const after = current.text.slice(selection.end);
  const added = paragraphs.slice(1).map((text) => ({ text, key: newKey() }));
  added[added.length - 1].text += after;
  const next = [...blocks];
  next[index] = { ...current, text: before + paragraphs[0] };
  next.splice(index + 1, 0, ...added);
  return { blocks: next, focusIndex: index + added.length };
}

const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

export function blockNeedsConfirmation(block: ScriptBlock, source: SourcePart[]): boolean {
  return (
    block.segmentIndex !== undefined &&
    // Only a real change counts: spaces, line breaks and focus alone do not make it an edit.
    normalize(block.text) !==
      normalize(
        source.find((part) =>
          block.partId ? part.part_id === block.partId : part.segment_index === block.segmentIndex,
        )?.display_text ?? "",
      )
  );
}

// What the person sees above a part. Position decides the meaning: the first part of the first
// product opens the whole live, the last part of the last product closes it.
export function partLabel(
  productIndex: number,
  productCount: number,
  partIndex: number,
  partCount: number,
): string {
  if (partCount <= 1) return "Lời Người dẫn AI nói về sản phẩm này";
  if (productIndex === 0 && partIndex === 0) return "Mở đầu buổi live";
  if (productIndex === productCount - 1 && partIndex === partCount - 1) return "Lời kết buổi live";
  if (partIndex === 0) return "Chuyển sang sản phẩm này";
  if (partIndex === 1) return "Giới thiệu sản phẩm";
  return `Phần ${partIndex + 1}`;
}

// How long KOL AI needs to read a script aloud. Measured on the real voice: about 10 characters a
// second at normal speed; the slower reading pace and numbers spoken in words bring it near 9.
const SPOKEN_CHARS_PER_SECOND = 9;
// The avatar session lasts at most about 25 minutes from the moment preparation starts.
export const AVATAR_SESSION_LIMIT_MINUTES = 25;
// Above this the script leaves too little room for the preparation time before going live.
export const SPOKEN_WARNING_MINUTES = 18;

export function estimateSpokenMinutes(texts: string[]): number {
  const characters = texts.reduce(
    (total, text) => total + text.replace(/\s+/g, " ").trim().length,
    0,
  );
  return Math.round(characters / SPOKEN_CHARS_PER_SECOND / 60);
}
