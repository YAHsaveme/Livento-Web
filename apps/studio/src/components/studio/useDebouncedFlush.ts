import { useCallback, useEffect, useRef } from "react";

// Runs `run` once, `delayMs` after the last schedule() (a slider drag, a burst of arrow keys).
// flush() runs it now if one is pending, and it also runs on unmount so a late edit is not lost.
export function useDebouncedFlush(run: () => void, delayMs: number) {
  const runRef = useRef(run);
  runRef.current = run;
  const timer = useRef(0);
  const pending = useRef(false);
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    if (!pending.current) return;
    pending.current = false;
    runRef.current();
  }, []);
  const schedule = useCallback(() => {
    pending.current = true;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, delayMs);
  }, [delayMs, flush]);
  useEffect(() => flush, [flush]);
  return { schedule, flush };
}
