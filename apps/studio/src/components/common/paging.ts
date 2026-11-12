// Client-side paging helpers shared by every customer list (page numbers are 1-based).
export function pageCount(total: number, size: number): number {
  if (!Number.isFinite(total) || total <= 0 || size <= 0) return 1;
  return Math.ceil(total / size);
}

export function clampPage(page: number, total: number, size: number): number {
  const last = pageCount(total, size);
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(Math.floor(page), last);
}

export function slicePage<T>(items: readonly T[], page: number, size: number): T[] {
  const current = clampPage(page, items.length, size);
  return items.slice((current - 1) * size, current * size);
}

/** Page (1-based) that contains items[index]; 1 when index is -1/out of range. */
export function pageOfIndex(index: number, size: number): number {
  return index < 0 || size <= 0 ? 1 : Math.floor(index / size) + 1;
}
