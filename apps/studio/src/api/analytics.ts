import {
  analyticsCost,
  analyticsLatency,
  analyticsOverview,
  analyticsPlatforms,
  analyticsTimeSeries,
  analyticsUsage,
  analyticsViewers,
  defaultSessionID,
  defaultTenantID,
  workspaces,
} from "../mockData";
import type {
  AnalyticsBreakdownItem,
  AnalyticsCostReport,
  AnalyticsLatencyReport,
  AnalyticsMetric,
  AnalyticsOverview,
  AnalyticsTimeSeries,
  AnalyticsViewerReport,
  WebTrafficReport,
} from "../types";
import type { ApiTransport } from "./transport";
import { asArray } from "./helpers";

export function createAnalyticsApi(transport: ApiTransport) {
  const actions = {
    async getAnalyticsOverview(tenantID = defaultTenantID): Promise<AnalyticsOverview> {
      return transport.request<AnalyticsOverview>(`/workspaces/${tenantID}/analytics/overview`, {
        mock: analyticsOverview,
      });
    },

    async getAnalyticsTimeSeries(
      tenantID = defaultTenantID,
      metric: AnalyticsMetric = "engagements",
    ): Promise<AnalyticsTimeSeries> {
      return transport.request<AnalyticsTimeSeries>(
        `/workspaces/${tenantID}/analytics/timeseries?metric=${metric}&interval=day`,
        {
          mock: { ...analyticsTimeSeries, metric },
        },
      );
    },

    async getAnalyticsUsage(tenantID = defaultTenantID): Promise<AnalyticsBreakdownItem[]> {
      const result = await transport.request<AnalyticsBreakdownItem[] | null>(
        `/workspaces/${tenantID}/analytics/usage`,
        { mock: analyticsUsage },
      );
      return asArray(result);
    },

    async getAnalyticsPlatforms(tenantID = defaultTenantID): Promise<AnalyticsBreakdownItem[]> {
      const result = await transport.request<AnalyticsBreakdownItem[] | null>(
        `/workspaces/${tenantID}/analytics/platforms`,
        { mock: analyticsPlatforms },
      );
      return asArray(result);
    },

    async getAnalyticsViewers(
      tenantID = defaultTenantID,
      sessionID = defaultSessionID,
    ): Promise<AnalyticsViewerReport> {
      const query = new URLSearchParams({
        session_id: sessionID,
        platform: "tiktok",
        interval: "5m",
      });
      return transport.request<AnalyticsViewerReport>(
        `/workspaces/${tenantID}/analytics/viewers?${query}`,
        { mock: analyticsViewers },
      );
    },

    async getAnalyticsLatency(
      tenantID = defaultTenantID,
      sessionID = defaultSessionID,
    ): Promise<AnalyticsLatencyReport> {
      const query = new URLSearchParams({ session_id: sessionID, interval: "hour" });
      return transport.request<AnalyticsLatencyReport>(
        `/workspaces/${tenantID}/analytics/latency?${query}`,
        { mock: analyticsLatency },
      );
    },

    async getAnalyticsCost(
      tenantID = defaultTenantID,
      sessionID = defaultSessionID,
    ): Promise<AnalyticsCostReport> {
      const query = new URLSearchParams({
        session_id: sessionID,
        interval: "day",
        group_by: "provider",
      });
      return transport.request<AnalyticsCostReport>(
        `/workspaces/${tenantID}/analytics/cost?${query}`,
        { mock: analyticsCost },
      );
    },

    // null = web traffic is not enabled (404); "error" = it could not be read (retry may help).
    async getAnalyticsWebTraffic(
      tenantID = defaultTenantID,
    ): Promise<WebTrafficReport | "error" | null> {
      try {
        return await transport.request<WebTrafficReport>(
          `/workspaces/${tenantID}/analytics/web-traffic`,
          { optional: true },
        );
      } catch (error) {
        return (error as { status?: number })?.status === 404 ? null : "error";
      }
    },
  };
  return actions;
}
