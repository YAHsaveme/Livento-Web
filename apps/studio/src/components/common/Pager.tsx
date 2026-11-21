import { useEffect, useState } from "react";
import { clampPage, pageCount, slicePage } from "./paging";

/**
 * Client-side paging for a list that is already in memory. Returns the rows of the current page and the
 * pager to render under them. The page resets to 1 when `resetKey` changes (search, filter, workspace) and
 * is clamped when the list shrinks. `focusIndex` keeps the page of a selected row in view when it changes.
 */
export function usePaged<T>(
  items: readonly T[],
  size: number,
  resetKey: string | number = "",
  focusIndex = -1,
) {
  // The page is stored together with the key it belongs to, so a changed key means page 1 in the SAME render
  // (no frame showing the old page of a new list).
  const [state, setState] = useState({ key: resetKey, page: 1 });
  const page = state.key === resetKey ? state.page : 1;
  const setPage = (next: number) => setState({ key: resetKey, page: next });
  useEffect(() => {
    setState((s) => (s.key === resetKey ? s : { key: resetKey, page: 1 }));
  }, [resetKey]);
  useEffect(() => {
    if (focusIndex >= 0) setState({ key: resetKey, page: Math.floor(focusIndex / size) + 1 });
    // Follows the selected row only when it moves (resetKey is read from the current render on purpose).
  }, [focusIndex, size]);
  const current = clampPage(page, items.length, size);
  return {
    rows: slicePage(items, current, size),
    /** Absolute index of the first row on this page. */
    offset: (current - 1) * size,
    pager: <Pager page={current} total={items.length} size={size} onPage={setPage} />,
  };
}

export function Pager({
  page,
  total,
  size,
  onPage,
  label = "Phân trang",
}: {
  page: number;
  total: number;
  size: number;
  onPage: (page: number) => void;
  label?: string;
}) {
  const last = pageCount(total, size);
  if (total <= size) return null;
  return (
    <nav className="list-pager" aria-label={label}>
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Trang trước
      </button>
      <span role="status" aria-live="polite">
        Trang {page}/{last}
      </span>
      <button type="button" disabled={page >= last} onClick={() => onPage(page + 1)}>
        Trang sau
      </button>
    </nav>
  );
}
