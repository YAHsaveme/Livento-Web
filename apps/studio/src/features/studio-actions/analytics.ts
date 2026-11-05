import type React from "react";
import { api } from "../../api";
import { analyticsAnswerAction, withTimeout } from "../../studio/startupData";
import type {
  AnalyticsBreakdownItem,
  AnalyticsCostReport,
  AnalyticsLatencyReport,
  AnalyticsMetric,
  AnalyticsOverview,
  AnalyticsTimeSeries,
  AnalyticsViewerReport,
  BudgetPolicyUpdate,
  BudgetSummary,
  WebTrafficReport,
} from "../../types";

interface AnalyticsContext {
  runAction: <T>(
    key: string,
    label: string,
    action: () => Promise<T>,
    onSuccess?: (result: T) => void,
  ) => Promise<T | undefined>;
  activeTenantID: string;
  setBudgetSummary: React.Dispatch<React.SetStateAction<BudgetSummary | null>>;
  analyticsMetric: AnalyticsMetric;
  selectedStreamID: string;
  setAnalyticsOverview: React.Dispatch<React.SetStateAction<AnalyticsOverview | null>>;
  setAnalyticsSeries: React.Dispatch<React.SetStateAction<AnalyticsTimeSeries | null>>;
  setAnalyticsUsage: React.Dispatch<React.SetStateAction<AnalyticsBreakdownItem[] | null>>;
  setAnalyticsPlatforms: React.Dispatch<React.SetStateAction<AnalyticsBreakdownItem[] | null>>;
  setAnalyticsViewers: React.Dispatch<React.SetStateAction<AnalyticsViewerReport | null>>;
  setAnalyticsLatency: React.Dispatch<React.SetStateAction<AnalyticsLatencyReport | null>>;
  setAnalyticsCost: React.Dispatch<React.SetStateAction<AnalyticsCostReport | null>>;
  setAnalyticsWebTraffic: React.Dispatch<React.SetStateAction<WebTrafficReport | "error" | null>>;
  setAnalyticsMetric: React.Dispatch<React.SetStateAction<AnalyticsMetric>>;
  // Reports loaded: the screen may show them (until then it shows an explanation, not demo numbers).
  markAnalyticsLoaded?: () => void;
  // Same gate and stream partition as the start-up read: a result for a stream the person has left,
  // or from a superseded attempt, is dropped instead of written, and the reports are re-read for the
  // stream now selected.
  beginAnalytics: () => () => boolean;
  currentStreamID: () => string;
  refetchForCurrentStream: () => void;
}

export function createAnalyticsActions(context: AnalyticsContext) {
  const {
    runAction,
    activeTenantID,
    setBudgetSummary,
    analyticsMetric,
    selectedStreamID,
    setAnalyticsOverview,
    setAnalyticsSeries,
    setAnalyticsUsage,
    setAnalyticsPlatforms,
    setAnalyticsViewers,
    setAnalyticsLatency,
    setAnalyticsCost,
    setAnalyticsWebTraffic,
    setAnalyticsMetric,
    markAnalyticsLoaded,
    beginAnalytics,
    currentStreamID,
    refetchForCurrentStream,
  } = context;
  async function reloadBudget() {
    await runAction(
      "budget-reload",
      "Làm mới ngân sách",
      () => api.getBudgetSummary(activeTenantID),
      setBudgetSummary,
    );
  }

  async function saveBudgetPolicy(update: BudgetPolicyUpdate) {
    await runAction(
      "budget-save",
      "Lưu chính sách ngân sách",
      () => api.updateBudgetPolicy(activeTenantID, update),
      (policy) => {
        setBudgetSummary((current) => (current ? { ...current, policy } : current));
      },
    );
  }

  async function reloadAnalytics(metric = analyticsMetric) {
    const startedFor = selectedStreamID;
    const current = beginAnalytics();
    await runAction(
      "analytics-reload",
      "Làm mới dữ liệu phân tích",
      () =>
        withTimeout(
          (async () => {
            const [overview, series, usage, platforms, viewers, latency, cost, webTraffic] =
              await Promise.all([
                api.getAnalyticsOverview(activeTenantID),
                api.getAnalyticsTimeSeries(activeTenantID, metric),
                api.getAnalyticsUsage(activeTenantID),
                api.getAnalyticsPlatforms(activeTenantID),
                api.getAnalyticsViewers(activeTenantID, selectedStreamID),
                api.getAnalyticsLatency(activeTenantID, selectedStreamID),
                api.getAnalyticsCost(activeTenantID, selectedStreamID),
                api.getAnalyticsWebTraffic(activeTenantID).catch(() => "error" as const),
              ]);
            return { overview, series, usage, platforms, viewers, latency, cost, webTraffic };
          })(),
        ),
      (result) => {
        const action = analyticsAnswerAction(current(), startedFor, currentStreamID());
        if (action !== "apply") return;
        setAnalyticsOverview(result.overview);
        setAnalyticsSeries(result.series);
        setAnalyticsUsage(result.usage);
        setAnalyticsPlatforms(result.platforms);
        setAnalyticsViewers(result.viewers);
        setAnalyticsLatency(result.latency);
        setAnalyticsCost(result.cost);
        setAnalyticsWebTraffic(result.webTraffic);
        markAnalyticsLoaded?.();
      },
    );
    // runAction suppresses onSuccess after a session switch. Recovery must still run,
    // but only while this analytics attempt owns the gate (never after a newer read).
    if (analyticsAnswerAction(current(), startedFor, currentStreamID()) === "refetch")
      refetchForCurrentStream();
  }

  function changeAnalyticsMetric(metric: AnalyticsMetric) {
    setAnalyticsMetric(metric);
    void reloadAnalytics(metric);
  }
  return { reloadBudget, saveBudgetPolicy, reloadAnalytics, changeAnalyticsMetric };
}
