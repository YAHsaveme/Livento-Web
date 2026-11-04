// M7 7.2: Studio start-up data is split in two.
// Essential (workspace, members, hosts, streams) decides whether Studio can open at all.
// Optional (moderation, budget, integrations, analytics) loads on its own after that: each part has
// its own timeout, its own loading/error state and its own "Chưa tải được ... / Thử lại" card, so a
// failing or hanging part never blocks Studio or the other parts.
import type { LiventoApi } from "../api";
import type { RealtimeConnectionState } from "../types";

export type OptionalKey = "moderation" | "budget" | "integrations";
export type StartupKey = OptionalKey | "analytics";
export type StartupState = "loading" | "error";

export const OPTIONAL_TIMEOUT_MS = 12_000;

// Retry completion can open the console or a first-run/workspace gate.
export function focusStartupDestination(root: Pick<Document, "querySelector">) {
  const destination =
    root.querySelector<HTMLElement>("#studio-main, main") ??
    root.querySelector<HTMLElement>(".studio-gate > section");
  if (!destination) return;
  destination.tabIndex = -1;
  destination.focus();
}

export const optionalLabels: Record<StartupKey, string> = {
  moderation: "hàng chờ duyệt bình luận",
  budget: "số liệu sử dụng và ngân sách",
  integrations: "danh sách kênh bán",
  analytics: "số liệu thống kê",
};

// Fixed customer-facing sentence for a failed essential load. Server text is never shown.
export const STUDIO_START_ERROR = "Không thể tải dữ liệu Studio. Vui lòng thử lại sau ít phút.";

type OptionalApi = Pick<
  LiventoApi,
  "listModerationQueue" | "getBudgetSummary" | "listPlatformIntegrations"
>;

export type OptionalOutcome<T> = { ok: true; value: T } | { ok: false };

// A request that never answers counts as a failure after timeoutMs (the request itself cannot be
// cancelled through the shared client, its late answer is simply ignored).
export function withTimeout<T>(request: Promise<T>, timeoutMs = OPTIONAL_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    request.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

// Never rejects.
export async function settle<T>(
  request: () => Promise<T>,
  timeoutMs = OPTIONAL_TIMEOUT_MS,
): Promise<OptionalOutcome<T>> {
  try {
    return { ok: true, value: await withTimeout(request(), timeoutMs) };
  } catch {
    return { ok: false };
  }
}

export function loadOptional(
  api: OptionalApi,
  tenantID: string,
  key: "moderation",
  timeoutMs?: number,
): Promise<OptionalOutcome<Awaited<ReturnType<OptionalApi["listModerationQueue"]>>>>;
export function loadOptional(
  api: OptionalApi,
  tenantID: string,
  key: "budget",
  timeoutMs?: number,
): Promise<OptionalOutcome<Awaited<ReturnType<OptionalApi["getBudgetSummary"]>>>>;
export function loadOptional(
  api: OptionalApi,
  tenantID: string,
  key: "integrations",
  timeoutMs?: number,
): Promise<OptionalOutcome<Awaited<ReturnType<OptionalApi["listPlatformIntegrations"]>>>>;
export function loadOptional(
  api: OptionalApi,
  tenantID: string,
  key: OptionalKey,
  timeoutMs = OPTIONAL_TIMEOUT_MS,
): Promise<OptionalOutcome<unknown>> {
  if (key === "moderation") return settle(() => api.listModerationQueue(tenantID), timeoutMs);
  if (key === "budget") return settle(() => api.getBudgetSummary(tenantID), timeoutMs);
  return settle(() => api.listPlatformIntegrations(tenantID), timeoutMs);
}

// Latest-request-wins per key: a slow answer from an older attempt (first load or an earlier retry)
// never overwrites the result of a newer one. invalidate() drops everything (unmount).
export function createRequestGate() {
  const latest = new Map<string, number>();
  let epoch = 0;
  let counter = 0;
  return {
    begin(key: string): () => boolean {
      const mine = ++counter;
      const myEpoch = epoch;
      latest.set(key, mine);
      return () => myEpoch === epoch && latest.get(key) === mine;
    },
    invalidate() {
      epoch++;
    },
  };
}

// Shown only when the live event feed drops while Studio itself is alive. "Vẫn đang chạy" is claimed
// only for a stream that is actually live; otherwise the sentence stays neutral.
export function realtimeLossNotice(
  state: RealtimeConnectionState,
  mode: string,
  ready: boolean,
  streamLive = false,
): string {
  if (!ready || mode === "mock") return "";
  if (state !== "reconnecting" && state !== "error") return "";
  const tail = streamLive
    ? "Phiên phát vẫn đang chạy; Studio đang tự nối lại và một số cập nhật có thể đến chậm."
    : "Studio đang tự nối lại và một số cập nhật có thể đến chậm.";
  return `Mất kết nối cập nhật trực tiếp. ${tail}`;
}

type AnalyticsApi = Pick<
  LiventoApi,
  | "listStreamEvents"
  | "getAnalyticsOverview"
  | "getAnalyticsTimeSeries"
  | "getAnalyticsUsage"
  | "getAnalyticsPlatforms"
  | "getAnalyticsViewers"
  | "getAnalyticsLatency"
  | "getAnalyticsCost"
  | "getAnalyticsWebTraffic"
>;

// Reports are secondary. Each read has its own timeout; `missing` is true when any of the seven
// reports behind the analytics screen could not be read.
export async function loadAnalyticsStartup(
  api: AnalyticsApi,
  tenantID: string,
  streamID: string,
  timeoutMs = OPTIONAL_TIMEOUT_MS,
) {
  const value = async <T>(request: () => Promise<T>) => {
    const outcome = await settle(request, timeoutMs);
    return outcome.ok ? outcome.value : null;
  };
  const [events, overview, series, usage, platforms, viewers, latency, cost, webTraffic] =
    await Promise.all([
      value(() => api.listStreamEvents(tenantID, streamID)),
      value(() => api.getAnalyticsOverview(tenantID)),
      value(() => api.getAnalyticsTimeSeries(tenantID, "engagements")),
      value(() => api.getAnalyticsUsage(tenantID)),
      value(() => api.getAnalyticsPlatforms(tenantID)),
      value(() => api.getAnalyticsViewers(tenantID, streamID)),
      value(() => api.getAnalyticsLatency(tenantID, streamID)),
      value(() => api.getAnalyticsCost(tenantID, streamID)),
      value(() => api.getAnalyticsWebTraffic(tenantID)),
    ]);
  const missing = [overview, series, usage, platforms, viewers, latency, cost].some((r) => !r);
  return {
    events,
    overview,
    series,
    usage,
    platforms,
    viewers,
    latency,
    cost,
    webTraffic,
    missing,
  };
}

// Analytics start-up was requested for `startedFor`. If the person switched stream meanwhile, the
// stream-level reports (events, viewers, latency, cost) belong to the wrong stream: drop them and ask
// for a re-read for the stream now selected. Tenant-level reports are unaffected.
export function partitionAnalyticsForStream<
  T extends { events?: unknown; viewers: unknown; latency: unknown; cost: unknown },
>(result: T, startedFor: string, currentStreamID: string) {
  const same = startedFor === currentStreamID;
  return {
    same,
    refetch: !same,
    streamLevel: same
      ? {
          events: result.events,
          viewers: result.viewers,
          latency: result.latency,
          cost: result.cost,
        }
      : null,
  };
}

// What to do with an analytics answer (start-up read or a "Thử lại" read): "drop" when a newer
// attempt superseded it, "refetch" when the person switched stream meanwhile, otherwise "apply".
// Dropped and refetched answers never write state nor clear an error.
export function analyticsAnswerAction(
  isCurrentAttempt: boolean,
  startedFor: string,
  currentStreamID: string,
): "apply" | "refetch" | "drop" {
  if (!isCurrentAttempt) return "drop";
  return startedFor === currentStreamID ? "apply" : "refetch";
}

// One wall-clock budget for essential startup; shared API/mutation deadlines stay unchanged.
export function createStartupAttempt(onTimeout: () => void, timeoutMs = 20_000) {
  let active = true;
  const timer = setTimeout(() => {
    if (!active) return;
    active = false;
    onTimeout();
  }, timeoutMs);
  return {
    current: () => active,
    finish: () => clearTimeout(timer),
    cancel: () => {
      active = false;
      clearTimeout(timer);
    },
  };
}
