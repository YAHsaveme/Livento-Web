// Shared by every admin read: at most 3 requests in flight, priority queue, one retry on 429.
// Without it the Overview fires 7-8 requests at once and trips nginx limit_req (2r/s, burst 5).
const MAX_PARALLEL = 3;
const MAX_RETRY_WAIT_MS = 5000;
const DEFAULT_RETRY_WAIT_MS = 1200;

type Waiter = { priority: number; seq: number; wake: () => void };

const abortError = () => new DOMException("Aborted", "AbortError");

export function createRequestLimiter(max = MAX_PARALLEL) {
  let running = 0;
  let seq = 0;
  const queue: Waiter[] = [];
  function pump() {
    while (running < max && queue.length) {
      queue.sort((a, b) => a.priority - b.priority || a.seq - b.seq);
      running += 1;
      queue.shift()!.wake();
    }
  }
  return {
    /** Lower priority number runs first. Resolves to a release function. */
    acquire(priority: number, signal?: AbortSignal): Promise<() => void> {
      return new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(abortError());
        const onAbort = () => {
          const i = queue.indexOf(waiter);
          if (i >= 0) queue.splice(i, 1);
          reject(abortError());
        };
        const waiter: Waiter = {
          priority,
          seq: seq++,
          wake: () => {
            signal?.removeEventListener("abort", onAbort);
            let done = false;
            resolve(() => {
              if (done) return;
              done = true;
              running -= 1;
              pump();
            });
          },
        };
        signal?.addEventListener("abort", onAbort, { once: true });
        queue.push(waiter);
        pump();
      });
    },
  };
}

export function retryAfterMs(response: Pick<Response, "headers">): number {
  const raw = response.headers?.get?.("Retry-After");
  const seconds = raw ? Number(raw) : NaN;
  const ms = Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : DEFAULT_RETRY_WAIT_MS;
  return Math.min(ms, MAX_RETRY_WAIT_MS);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

const shared = createRequestLimiter();

// Revenue and overview are the first cards on the page, so they go first.
export function routePriority(path: string): number {
  if (path === "overview" || path === "revenue") return 0;
  if (path.startsWith("analytics/") || path === "feedback/summary") return 1;
  return 2;
}

/** Runs `send` under the shared limiter; a 429 is retried once after Retry-After (slot released while waiting). */
export async function limitedFetch(
  priority: number,
  signal: AbortSignal | undefined,
  send: () => Promise<Response>,
  limiter = shared,
  wait: (ms: number, signal?: AbortSignal) => Promise<void> = sleep,
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const release = await limiter.acquire(priority, signal);
    let response: Response;
    try {
      response = await send();
    } finally {
      release();
    }
    if (response.status !== 429 || attempt >= 1) return response;
    await wait(retryAfterMs(response), signal);
  }
}
