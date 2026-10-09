import { hasPlatformClaim } from "./session.ts";
import {
  parseAdminMerchants,
  parseAdminOverview,
  parseAdminRevenue,
  parseAdminUsers,
  parseAuditSecurity,
  parseDashboard,
  parseDataQuality,
  parseFeedbackPage,
  parseFeedbackSummary,
  parseGeography,
  parseRealtime,
  parseStudioAnalytics,
  parseSurveyContacts,
  parseWebAnalytics,
  queryString,
  type AdminAuditSecurityV2,
  type AdminMerchantsV2,
  type AdminOverviewV2,
  type AdminRevenueV2,
  type AdminUsersV2,
  type AnalyticsDataQualityV2,
  type AnalyticsGeographyV2,
  type AnalyticsRealtimeV2,
  type AnalyticsSurfaceReportV2,
  type Dashboard,
  type DashboardQuery,
  type FeedbackPageV2,
  type FeedbackSummaryV2,
  type SurveyContactsV2,
} from "./contracts.ts";
import {
  analyticsQueryString,
  businessQueryString,
  feedbackListQueryString,
  feedbackSummaryQueryString,
  surveyContactsQueryString,
  type AdminPagedQuery,
  type AdminRangeQuery,
  type FeedbackListQuery,
  type SurveyContactsQuery,
} from "./query.ts";

export class PlatformReadError extends Error {
  public readonly status: number;
  constructor(status: number) {
    super("PLATFORM_READ_FAILED");
    this.status = status;
  }
}

// This client captures the separate admin identity. It never refreshes a merchant session or
// delegates to the merchant transport, including when development demo flags are enabled.
export async function readDashboard(
  token: string,
  query: DashboardQuery,
  signal: AbortSignal,
): Promise<Dashboard> {
  if (!hasPlatformClaim(token)) throw new PlatformReadError(403);
  const params = queryString(query);
  const base = adminBase();
  const response = await fetch(`${base}/platform-admin/dashboard?${params}`, {
    method: "GET",
    signal,
    credentials: "omit",
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "X-Livento-Client": "web" },
  });
  if (!response.ok) throw new PlatformReadError(response.status);
  const data = parseDashboard(await response.json());
  if (
    Date.parse(data.window.from) !== Date.parse(query.from) ||
    Date.parse(data.window.to) !== Date.parse(query.to) ||
    data.merchants.limit !== query.limit ||
    data.merchants.offset !== query.offset
  )
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}

// Operator email/password exchange. Same isolation as readDashboard: no cookies, no merchant transport.
export async function loginPlatformAdmin(email: string, password: string): Promise<string> {
  const base = adminBase();
  const response = await fetch(`${base}/platform-admin/login`, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Livento-Client": "web" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new PlatformReadError(response.status);
  const body: unknown = await response.json();
  const token =
    body && typeof body === "object" ? (body as { access_token?: unknown }).access_token : "";
  if (typeof token !== "string" || !hasPlatformClaim(token)) throw new PlatformReadError(502);
  return token;
}


type Parser<T> = (value: unknown) => T;

function adminBase(): string {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  return (env?.VITE_LIVENTO_API_BASE_URL || "/api/v1").replace(/\/$/, "");
}
async function adminRead<T>(
  token: string,
  path: string,
  query: string,
  signal: AbortSignal,
  parse: Parser<T>,
): Promise<T> {
  if (!hasPlatformClaim(token)) throw new PlatformReadError(403);
  const suffix = query ? `?${query}` : "";
  const response = await fetch(`${adminBase()}/platform-admin/${path}${suffix}`, {
    method: "GET",
    signal,
    credentials: "omit",
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "X-Livento-Client": "web" },
  });
  if (!response.ok) throw new PlatformReadError(response.status);
  return parse(await response.json());
}
function sameWindow(actual: { from: string; to: string }, expected: { from: string; to: string }) {
  return Date.parse(actual.from) === Date.parse(expected.from) && Date.parse(actual.to) === Date.parse(expected.to);
}
function assertWindow(actual: { from: string; to: string }, expected: { from: string; to: string }) {
  if (!sameWindow(actual, expected)) throw new Error("MISMATCHED_RESPONSE_SCOPE");
}
function assertPage(actual: { limit: number; offset: number }, expected: { limit: number; offset: number }) {
  if (actual.limit !== expected.limit || actual.offset !== expected.offset) throw new Error("MISMATCHED_RESPONSE_SCOPE");
}

export async function readAdminOverview(token: string, query: AdminPagedQuery, signal: AbortSignal): Promise<AdminOverviewV2> {
  const data = await adminRead(token, "overview", businessQueryString(query), signal, parseAdminOverview);
  assertWindow(data.window, query);
  if (data.bucket !== query.bucket) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
export async function readAdminUsers(token: string, query: AdminPagedQuery, signal: AbortSignal): Promise<AdminUsersV2> {
  const data = await adminRead(token, "users", businessQueryString(query), signal, parseAdminUsers);
  assertPage(data, query);
  return data;
}
export async function readAdminRevenue(token: string, query: AdminPagedQuery, signal: AbortSignal): Promise<AdminRevenueV2> {
  const data = await adminRead(token, "revenue", businessQueryString(query), signal, parseAdminRevenue);
  assertWindow(data.window, query);
  assertPage(data, query);
  return data;
}
export async function readAdminMerchants(token: string, query: AdminPagedQuery, signal: AbortSignal): Promise<AdminMerchantsV2> {
  const data = await adminRead(token, "merchants", businessQueryString(query), signal, parseAdminMerchants);
  assertPage(data, query);
  return data;
}
export async function readAuditSecurity(token: string, query: AdminPagedQuery, signal: AbortSignal): Promise<AdminAuditSecurityV2> {
  const data = await adminRead(token, "audit-security", businessQueryString(query), signal, parseAuditSecurity);
  assertPage(data, query);
  return data;
}

async function readSurface(token: string, surface: "web" | "studio", query: AdminRangeQuery, signal: AbortSignal): Promise<AnalyticsSurfaceReportV2> {
  const parse = surface === "web" ? parseWebAnalytics : parseStudioAnalytics;
  const data = await adminRead(token, `analytics/${surface}`, analyticsQueryString(query), signal, parse);
  assertWindow({ from: data.summary.from, to: data.summary.to }, query);
  if (data.bucket !== query.bucket) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
export function readWebAnalytics(token: string, query: AdminRangeQuery, signal: AbortSignal) {
  return readSurface(token, "web", query, signal);
}
export function readStudioAnalytics(token: string, query: AdminRangeQuery, signal: AbortSignal) {
  return readSurface(token, "studio", query, signal);
}
export async function readRealtime(token: string, signal: AbortSignal): Promise<AnalyticsRealtimeV2> {
  return adminRead(token, "analytics/realtime", "", signal, parseRealtime);
}
export async function readGeography(token: string, query: AdminRangeQuery, signal: AbortSignal): Promise<AnalyticsGeographyV2> {
  const data = await adminRead(token, "analytics/geography", analyticsQueryString(query), signal, parseGeography);
  assertWindow({ from: data.website.from, to: data.website.to }, query);
  assertWindow({ from: data.studio.from, to: data.studio.to }, query);
  return data;
}
export async function readDataQuality(token: string, query: AdminRangeQuery, signal: AbortSignal): Promise<AnalyticsDataQualityV2> {
  const data = await adminRead(token, "data-quality", analyticsQueryString(query), signal, parseDataQuality);
  assertWindow({ from: data.website.from, to: data.website.to }, query);
  assertWindow({ from: data.studio.from, to: data.studio.to }, query);
  return data;
}

export async function readFeedbackSummary(token: string, query: AdminRangeQuery, signal: AbortSignal): Promise<FeedbackSummaryV2> {
  const data = await adminRead(token, "feedback/summary", feedbackSummaryQueryString(query), signal, parseFeedbackSummary);
  assertWindow(data.window, query);
  if (data.bucket !== query.bucket) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
export async function readFeedbackPage(token: string, query: FeedbackListQuery, signal: AbortSignal): Promise<FeedbackPageV2> {
  const data = await adminRead(token, "feedback", feedbackListQueryString(query), signal, parseFeedbackPage);
  assertPage(data, query);
  return data;
}
export async function readSurveyContacts(token: string, query: SurveyContactsQuery, signal: AbortSignal): Promise<SurveyContactsV2> {
  const data = await adminRead(token, "survey-contacts", surveyContactsQueryString(query), signal, parseSurveyContacts);
  assertWindow(data.window, query);
  assertPage(data, query);
  if (data.channel !== query.channel || data.cohort !== query.cohort) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
