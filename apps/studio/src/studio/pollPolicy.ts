// Sparse background reads for the live re-entry banners. Rules: one request at a time, nothing while
// the tab is hidden (one refresh when it shows again), the interval doubles after a failure (and honours
// Retry-After) up to a ceiling, and goes back to the base interval after a success.

export const POLL_MAX_MS = 300_000;

export function retryAfterMs(error: unknown): number {
  const seconds = (error as { retryAfterS?: unknown } | null)?.retryAfterS;
  return typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0
    ? seconds * 1000
    : 0;
}

export function nextPollDelay(
  current: number,
  baseMs: number,
  outcome: { ok: true } | { ok: false; error?: unknown },
  maxMs = POLL_MAX_MS,
): number {
  if (outcome.ok) return baseMs;
  return Math.min(Math.max(current * 2, retryAfterMs(outcome.error), baseMs), maxMs);
}

export interface SparsePollOptions {
  read: () => Promise<void>;
  baseMs: number;
  /** Minimum gap between two reads, also for the "tab shown again" refresh. */
  minGapMs?: number;
  hidden?: () => boolean;
  /** Subscribe to "tab became visible"; returns an unsubscribe. */
  onShow?: (callback: () => void) => () => void;
  now?: () => number;
  /** Run once right away (after the first gap check) instead of waiting one interval. */
  immediate?: boolean;
}

export function startSparsePoll(options: SparsePollOptions): () => void {
  const { read, baseMs, minGapMs = 10_000, hidden = () => false } = options;
  const now = options.now ?? Date.now;
  let delay = baseMs;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inflight = false;
  let stopped = false;
  let lastRun = -Infinity;

  const schedule = () => {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(() => void tick(), delay);
  };
  async function tick() {
    if (stopped) return;
    if (hidden() || inflight) return schedule(); // no request while hidden or still waiting
    inflight = true;
    lastRun = now();
    try {
      await read();
      delay = nextPollDelay(delay, baseMs, { ok: true });
    } catch (error) {
      delay = nextPollDelay(delay, baseMs, { ok: false, error });
    } finally {
      inflight = false;
      schedule();
    }
  }
  const stopShow = options.onShow?.(() => {
    if (stopped || inflight || hidden() || now() - lastRun < minGapMs) return;
    clearTimeout(timer);
    void tick();
  });
  if (options.immediate) void tick();
  else schedule();
  return () => {
    stopped = true;
    clearTimeout(timer);
    stopShow?.();
  };
}

/** At most one trailing call per key every `waitMs`; later calls inside the window replace the pending one. */
export function createTrailingRunner(waitMs: number) {
  const pending = new Map<string, { timer: ReturnType<typeof setTimeout>; run: () => void }>();
  return {
    schedule(key: string, run: () => void) {
      const existing = pending.get(key);
      if (existing) {
        existing.run = run;
        return;
      }
      const entry = {
        run,
        timer: setTimeout(() => {
          pending.delete(key);
          entry.run();
        }, waitMs),
      };
      pending.set(key, entry);
    },
    cancel() {
      for (const entry of pending.values()) clearTimeout(entry.timer);
      pending.clear();
    },
  };
}
