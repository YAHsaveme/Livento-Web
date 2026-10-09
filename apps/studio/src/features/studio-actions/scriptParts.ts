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

// What the person sees above a part. Position decides the meaning: the first part of the first
// product opens the whole live, the last part of the last product closes it.
export function partLabel(
  productIndex: number,
  productCount: number,
  partIndex: number,
  partCount: number,
): string {
  if (partCount <= 1) return "Lời KOL AI nói về sản phẩm này";
  if (productIndex === 0 && partIndex === 0) return "Mở đầu buổi live";
  if (productIndex === productCount - 1 && partIndex === partCount - 1) return "Lời kết buổi live";
  if (partIndex === 0) return "Chuyển sang sản phẩm này";
  if (partIndex === 1) return "Giới thiệu sản phẩm";
  return `Phần ${partIndex + 1}`;
}
