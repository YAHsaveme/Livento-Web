import { limitedFetch, routePriority } from "./requestLimiter.ts";
import { hasPlatformClaim } from "./session.ts";
import {
  parseAdminSessionCosts,
  type AdminSessionCosts,
  type SessionCostsQuery,
} from "./sessionCostContracts.ts";
import {
  parseAdminTenantCosts,
  type AdminTenantCosts,
  type TenantCostsQuery,
} from "./tenantCostContracts.ts";
import {
  creditUUID,
  parseCreditCommand,
  parseCreditInput,
  parseCreditSummary,
  type CreditCommand,
  type CreditInput,
} from "./creditContracts.ts";
import { parseTenantWallets } from "./walletContracts.ts";
import { parseRevenuePlans } from "./revenuePlansContracts.ts";
import { echoedBasisMatches, isPaidCohortInWindow } from "./revenueTimeBasis.ts";
import { auditRowsQueryString, parseAuditRows, type AuditRowsQuery } from "./auditRowsContracts.ts";
import { parseLemonSliceAgent } from "./avatarQuickAdd.ts";
import {
  AvatarApiError,
  avatarAgentPattern,
  avatarErrorFields,
  isAvatarUUID,
  parseAvatarDetail,
  parseAvatarEnvelope,
  parseAvatarList,
  type AvatarErrorField,
  type AvatarStatusBody,
  type AvatarWriteBody,
} from "./avatarContracts.ts";
import { parseCommunications } from "./operationsContracts.ts";
import {
  isSupportUUID,
  parseSupportPage,
  parseSupportSummary,
  parseSupportCase,
  parseSupportHistory,
  parseSupportCommand,
  parseSupportCommandResult,
  type SupportCommand,
} from "./supportContracts.ts";
import {
  supportQueryString,
  supportSummaryQueryString,
  supportHistoryQueryString,
  type SupportQuery,
  type SupportFilters,
  type SupportPagination,
} from "./supportQuery.ts";
import {
  adminTimestampNanos,
  adminQueryTimestampNanos,
  parseAdminCustomerDetail,
  parseAdminMerchants,
  parseContactRevealInput,
  parseContactRevealResult,
  parseAdminOverview,
  parseAdminRevenue,
  parseAdminRevenueOrders,
  parseAdminUsers,
  parseAuditSecurity,
  parseDashboard,
  parseDataQuality,
  parseFeedbackSummary,
  parseFeedbackPage,
  parseSurveyContacts,
  parseGeography,
  parseRealtime,
  parseStudioAnalytics,
  parseWebAnalytics,
  queryString,
  type AdminAuditSecurityV2,
  type AdminCustomerDetailV2,
  type AdminMerchantsV2,
  type ContactRevealInput,
  type ContactRevealResult,
  type AdminOverviewV2,
  type AdminRevenueV2,
  type AdminRevenueOrdersV2,
  type AdminUsersV2,
  type AnalyticsDataQualityV2,
  type AnalyticsGeographyV2,
  type AnalyticsRealtimeV2,
  type AnalyticsSurfaceReportV2,
  type Dashboard,
  type DashboardQuery,
  type FeedbackSummaryV2,
  type FeedbackPageV2,
  type SurveyContactsV2,
} from "./contracts.ts";
import {
  analyticsQueryString,
  operationalQueryString,
  businessQueryString,
  feedbackSummaryQueryString,
  feedbackListQueryString,
  surveyContactsQueryString,
  type AdminPagedQuery,
  type AdminRangeQuery,
  type FeedbackListQuery,
  type SurveyContactsQuery,
  revenueOrdersQueryString,
  type RevenueOrdersQuery,
} from "./query.ts";

import { safeRequestId } from "./adminFailure.ts";

export class PlatformReadError extends Error {
  public readonly status: number;
  /** The API error code of a failed write, when the body carried one. */
  public readonly code: string;
  /** The sanitised request id of a refused read (header or error envelope); never the body itself. */
  public readonly requestId?: string;
  constructor(status: number, code = "", requestId?: string) {
    super("PLATFORM_READ_FAILED");
    this.status = status;
    this.code = code;
    if (requestId) this.requestId = requestId;
  }
}

// Only the request id of a refused answer is read, from the header or the error envelope. The body
// is not kept, so nothing else it says can reach the page.
async function refusedRead(response: Response): Promise<PlatformReadError> {
  let id = safeRequestId(response.headers.get("X-Request-Id"));
  if (!id) {
    try {
      const body = (await response.clone().json()) as { request_id?: unknown } | null;
      id = safeRequestId(body?.request_id);
    } catch {
      // Not JSON (a gateway page): the status alone describes the failure.
    }
  }
  return new PlatformReadError(response.status, "", id);
}

function supportID(id: string): string {
  if (!isSupportUUID(id)) throw new Error("INVALID_SUPPORT_ID");
  return id;
}
export async function readSupportPage(token: string, query: SupportQuery, signal: AbortSignal) {
  const data = await adminRead(
    token,
    "support-cases",
    supportQueryString(query),
    signal,
    parseSupportPage,
  );
  assertPage(data, query);
  if (
    data.items.some(
      (item) =>
        (query.status && item.status !== query.status) ||
        (query.priority && item.priority !== query.priority) ||
        (query.assignee && item.assignee !== query.assignee) ||
        (query.requester_id && item.requester_id !== query.requester_id) ||
        (query.tenant_id && item.tenant_id !== query.tenant_id),
    )
  )
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
export async function readSupportSummary(
  token: string,
  query: SupportFilters,
  signal: AbortSignal,
) {
  return adminRead(
    token,
    "support-cases/summary",
    supportSummaryQueryString(query),
    signal,
    parseSupportSummary,
  );
}
export async function readSupportCase(token: string, id: string, signal: AbortSignal) {
  const data = await adminRead(
    token,
    `support-cases/${supportID(id)}`,
    "",
    signal,
    parseSupportCase,
  );
  if (data.id !== id) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
export async function readSupportHistory(
  token: string,
  id: string,
  query: SupportPagination,
  signal: AbortSignal,
) {
  const data = await adminRead(
    token,
    `support-cases/${supportID(id)}/history`,
    supportHistoryQueryString(query),
    signal,
    parseSupportHistory,
  );
  assertPage(data, query);
  if (data.items.some((item) => item.case_id !== id)) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
export async function commandSupportCase(
  token: string,
  id: string,
  command: SupportCommand,
  idempotencyKey: string,
) {
  if (!hasPlatformClaim(token)) throw new PlatformReadError(403);
  supportID(id);
  supportID(idempotencyKey);
  const body = parseSupportCommand(command);
  const response = await fetch(`${adminBase()}/platform-admin/support-cases/${id}/commands`, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
      "X-Livento-Client": "web",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new PlatformReadError(response.status);
  const data = parseSupportCommandResult(await response.json());
  if (data.id !== id) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}

// This client captures the separate admin identity. It never refreshes a merchant session or
// delegates to the merchant transport, including when development demo flags are enabled.
export async function readDashboard(
  token: string,
  query: DashboardQuery,
  signal: AbortSignal,
): Promise<Dashboard> {
  if (!hasPlatformClaim(token)) throw new PlatformReadError(403);
  // Dashboard participates in the paired-release read allowlist.
  if (!verifiedAggregateRoutes.has("dashboard")) throw new PlatformReadError(404);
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

// Compile-time read allowlist for the paired feat/platform-admin-v2-backend release.
// Its implemented routes and contract tests are repository evidence, not runtime verification.
const verifiedAggregateRoutes = new Set<string>();
for (const path of [
  "overview",
  "revenue",
  "revenue/orders",
  "revenue/plans",
  "costs/sessions",
  "costs/tenants",
  "users",
  "merchants",
  "feedback/summary",
  "feedback",
  "survey-contacts",
  "analytics/web",
  "analytics/studio",
  "analytics/realtime",
  "analytics/geography",
  "data-quality",
  "audit-security",
  "audit/rows",
  "support-cases",
  "support-cases/summary",
])
  verifiedAggregateRoutes.add(path);

function isVerifiedReadRoute(path: string): boolean {
  if (verifiedAggregateRoutes.has(path)) return true;
  if (path === "operations/communications") return true;
  if (
    /^tenants\/[0-9a-f-]{36}\/(credit-summary|wallets)$/.test(path) ||
    /^credit-commands\/[0-9a-f-]{36}$/.test(path) ||
    /^customers\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(path)
  )
    return true;
  if (path === "avatars" || /^avatars\/[0-9a-f-]{36}$/.test(path)) return true;
  const detail = /^support-cases\/([^/]+)(?:\/history)?$/.exec(path);
  return detail !== null && isSupportUUID(detail[1]);
}

export async function readAdminCustomerDetail(
  token: string,
  id: string,
  signal: AbortSignal,
): Promise<AdminCustomerDetailV2> {
  id = creditUUID(id);
  const data = await adminRead(token, `customers/${id}`, "", signal, parseAdminCustomerDetail);
  if (data.customer.id.toLowerCase() !== id) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
// Audited disclosure: the caller owns the returned value and must keep it in component state only.
export async function revealCustomerContact(
  token: string,
  id: string,
  input: ContactRevealInput,
  signal: AbortSignal,
): Promise<ContactRevealResult> {
  if (!hasPlatformClaim(token)) throw new PlatformReadError(403);
  id = creditUUID(id);
  const body = parseContactRevealInput(input);
  signal.throwIfAborted();
  const response = await fetch(`${adminBase()}/platform-admin/customers/${id}/contacts/reveal`, {
    method: "POST",
    signal,
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Livento-Client": "web",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new PlatformReadError(response.status);
  const data = parseContactRevealResult(await response.json());
  if (data.customer_id.toLowerCase() !== id || data.field !== body.field)
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
export async function readTenantCreditSummary(token: string, tenant: string, signal: AbortSignal) {
  return adminRead(
    token,
    `tenants/${creditUUID(tenant)}/credit-summary`,
    "",
    signal,
    parseCreditSummary,
  );
}
export async function readTenantWallets(token: string, tenant: string, signal: AbortSignal) {
  tenant = creditUUID(tenant);
  const data = await adminRead(token, `tenants/${tenant}/wallets`, "", signal, parseTenantWallets);
  if (data.tenant_id !== tenant) throw Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
export async function readRevenueByPlan(
  token: string,
  query: { from: string; to: string },
  signal: AbortSignal,
) {
  return adminRead(
    token,
    "revenue/plans",
    new URLSearchParams({ from: query.from, to: query.to }).toString(),
    signal,
    parseRevenuePlans,
  );
}
export async function readCreditCommand(token: string, id: string, signal: AbortSignal) {
  id = creditUUID(id);
  const command = await adminRead(token, `credit-commands/${id}`, "", signal, parseCreditCommand);
  if (command.id !== id) throw Error("MISMATCHED_RESPONSE_SCOPE");
  return command;
}
async function creditWrite(
  token: string,
  path: string,
  body: CreditInput | undefined,
  signal: AbortSignal,
) {
  if (!hasPlatformClaim(token)) throw new PlatformReadError(403);
  signal.throwIfAborted();
  const response = await fetch(`${adminBase()}/platform-admin/${path}`, {
    method: "POST",
    signal,
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Livento-Client": "web",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const error = body && typeof body === "object" ? (body as { error?: unknown }).error : null;
    const code = error && typeof error === "object" ? (error as { code?: unknown }).code : "";
    throw new PlatformReadError(response.status, typeof code === "string" ? code : "");
  }
  return parseCreditCommand(await response.json());
}
export async function createCreditCommand(token: string, input: CreditInput, signal: AbortSignal) {
  const body = parseCreditInput(input);
  const command = await creditWrite(token, "credit-commands", body, signal);
  // Existing unresolved intent can differ in amount/reason; review the returned immutable payload.
  if (command.tenant_id !== body.tenant_id) throw Error("MISMATCHED_RESPONSE_SCOPE");
  return command;
}
async function creditAction(
  token: string,
  command: CreditCommand,
  action: "dispatch" | "reconcile",
  signal: AbortSignal,
) {
  const id = creditUUID(command.id);
  if (
    action === "dispatch"
      ? command.status !== "draft"
      : !["dispatching", "pending_reconciliation"].includes(command.status)
  )
    throw Error("INVALID_CREDIT_STATE");
  const result = await creditWrite(token, `credit-commands/${id}/${action}`, undefined, signal);
  if (
    result.id !== id ||
    result.tenant_id !== command.tenant_id ||
    result.amount_ms !== command.amount_ms ||
    result.reason !== command.reason
  )
    throw Error("MISMATCHED_RESPONSE_SCOPE");
  return result;
}
export const dispatchCreditCommand = (token: string, command: CreditCommand, signal: AbortSignal) =>
  creditAction(token, command, "dispatch", signal);
export const reconcileCreditCommand = (
  token: string,
  command: CreditCommand,
  signal: AbortSignal,
) => creditAction(token, command, "reconcile", signal);
export async function readCommunications(
  token: string,
  query: AdminRangeQuery,
  signal: AbortSignal,
) {
  const data = await adminRead(
    token,
    "operations/communications",
    analyticsQueryString(query),
    signal,
    parseCommunications,
  );
  assertWindow(data.window, query);
  return data;
}

export function adminBase(): string {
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
  if (!isVerifiedReadRoute(path)) throw new PlatformReadError(404);
  const suffix = query ? `?${query}` : "";
  const response = await limitedFetch(routePriority(path), signal, () =>
    fetch(`${adminBase()}/platform-admin/${path}${suffix}`, {
      method: "GET",
      signal,
      credentials: "omit",
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, "X-Livento-Client": "web" },
    }),
  );
  if (!response.ok) throw await refusedRead(response);
  return parse(await response.json());
}
function sameWindow(actual: { from: string; to: string }, expected: { from: string; to: string }) {
  return (
    adminTimestampNanos(actual.from) === adminQueryTimestampNanos(expected.from) &&
    adminTimestampNanos(actual.to) === adminQueryTimestampNanos(expected.to)
  );
}
function assertWindow(
  actual: { from: string; to: string },
  expected: { from: string; to: string },
) {
  if (!sameWindow(actual, expected)) throw new Error("MISMATCHED_RESPONSE_SCOPE");
}
function assertPage(
  actual: { limit: number; offset: number },
  expected: { limit: number; offset: number },
) {
  if (actual.limit !== expected.limit || actual.offset !== expected.offset)
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
}

export async function readAdminOverview(
  token: string,
  query: AdminPagedQuery,
  signal: AbortSignal,
): Promise<AdminOverviewV2> {
  const data = await adminRead(
    token,
    "overview",
    businessQueryString(query),
    signal,
    parseAdminOverview,
  );
  assertWindow(data.window, query);
  if (data.bucket !== query.bucket) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}

export async function readAdminRevenue(
  token: string,
  query: AdminPagedQuery,
  signal: AbortSignal,
): Promise<AdminRevenueV2> {
  const data = await adminRead(
    token,
    "revenue",
    businessQueryString(query),
    signal,
    parseAdminRevenue,
  );
  assertWindow(data.window, query);
  assertPage(data, query);
  if (data.bucket !== query.bucket) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
export async function readAdminRevenueOrders(
  token: string,
  query: RevenueOrdersQuery,
  signal: AbortSignal,
): Promise<AdminRevenueOrdersV2> {
  const data = await adminRead(
    token,
    "revenue/orders",
    revenueOrdersQueryString(query),
    signal,
    parseAdminRevenueOrders,
  );
  assertWindow(data.window, query);
  assertPage(data, query);
  if (
    data.order_status !== (query.order_status ?? "") ||
    data.credit_grant !== (query.credit_grant ?? "") ||
    (data.plan_code ?? "") !== (query.plan_code ?? "") ||
    (data.product_kind ?? "") !== (query.product_kind ?? "")
  )
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
  // The echoed filter is not enough: every returned row must itself satisfy it.
  if (
    data.items.some(
      (item) =>
        (data.order_status !== "" && item.status !== data.order_status) ||
        (data.credit_grant !== "" && item.credit_grant_status !== data.credit_grant) ||
        (query.plan_code !== undefined && item.plan_code !== query.plan_code) ||
        (query.product_kind !== undefined && item.product_kind !== query.product_kind) ||
        (query.order_id !== undefined && item.order_id !== query.order_id.toLowerCase()),
    )
  )
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
  // A paid_at answer must say so (even when empty) and its rows must prove it; no silent fallback.
  if (!echoedBasisMatches(query.time_basis, data.time_basis))
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
  if (query.time_basis === "paid_at" && !isPaidCohortInWindow(data.items, data.window))
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
export async function readAdminSessionCosts(
  token: string,
  query: SessionCostsQuery,
  signal: AbortSignal,
): Promise<AdminSessionCosts> {
  const data = await adminRead(
    token,
    "costs/sessions",
    operationalQueryString(query),
    signal,
    parseAdminSessionCosts,
  );
  assertWindow(data.window, query);
  assertPage(data, query);
  return data;
}
export async function readAdminUsers(
  token: string,
  query: AdminPagedQuery,
  signal: AbortSignal,
): Promise<AdminUsersV2> {
  const data = await adminRead(token, "users", businessQueryString(query), signal, parseAdminUsers);
  assertPage(data, query);
  return data;
}
export async function readFeedbackPage(
  token: string,
  query: FeedbackListQuery,
  signal: AbortSignal,
): Promise<FeedbackPageV2> {
  const data = await adminRead(
    token,
    "feedback",
    feedbackListQueryString(query),
    signal,
    parseFeedbackPage,
  );
  assertPage(data, query);
  if (
    data.applied_status !== (query.status || undefined) ||
    (query.status && data.items.some((item) => item.status !== query.status))
  )
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
export async function readSurveyContacts(
  token: string,
  query: SurveyContactsQuery,
  signal: AbortSignal,
): Promise<SurveyContactsV2> {
  const data = await adminRead(
    token,
    "survey-contacts",
    surveyContactsQueryString(query),
    signal,
    parseSurveyContacts,
  );
  assertWindow(data.window, query);
  assertPage(data, query);
  if (data.channel !== query.channel || data.cohort !== query.cohort)
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}
export async function readAdminMerchants(
  token: string,
  query: AdminPagedQuery,
  signal: AbortSignal,
): Promise<AdminMerchantsV2> {
  const data = await adminRead(
    token,
    "merchants",
    businessQueryString(query),
    signal,
    parseAdminMerchants,
  );
  assertPage(data, query);
  return data;
}
export async function readAuditSecurity(
  token: string,
  query: AdminPagedQuery,
  signal: AbortSignal,
): Promise<AdminAuditSecurityV2> {
  const data = await adminRead(
    token,
    "audit-security",
    businessQueryString(query),
    signal,
    parseAuditSecurity,
  );
  assertPage(data, query);
  return data;
}

/** Row-level access log, newest first. */
export async function readAuditRows(token: string, query: AuditRowsQuery, signal: AbortSignal) {
  const data = await adminRead(
    token,
    "audit/rows",
    auditRowsQueryString(query),
    signal,
    parseAuditRows,
  );
  if (data.offset !== query.offset) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}

async function readSurface(
  token: string,
  surface: "web" | "studio",
  query: AdminRangeQuery,
  signal: AbortSignal,
): Promise<AnalyticsSurfaceReportV2> {
  const parse = surface === "web" ? parseWebAnalytics : parseStudioAnalytics;
  const data = await adminRead(
    token,
    `analytics/${surface}`,
    analyticsQueryString(query),
    signal,
    parse,
  );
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
export async function readRealtime(
  token: string,
  signal: AbortSignal,
): Promise<AnalyticsRealtimeV2> {
  return adminRead(token, "analytics/realtime", "", signal, parseRealtime);
}
export async function readGeography(
  token: string,
  query: AdminRangeQuery,
  signal: AbortSignal,
): Promise<AnalyticsGeographyV2> {
  const data = await adminRead(
    token,
    "analytics/geography",
    analyticsQueryString(query),
    signal,
    parseGeography,
  );
  assertWindow({ from: data.website.from, to: data.website.to }, query);
  assertWindow({ from: data.studio.from, to: data.studio.to }, query);
  return data;
}
export async function readDataQuality(
  token: string,
  query: AdminRangeQuery,
  signal: AbortSignal,
): Promise<AnalyticsDataQualityV2> {
  const data = await adminRead(
    token,
    "data-quality",
    analyticsQueryString(query),
    signal,
    parseDataQuality,
  );
  assertWindow({ from: data.website.from, to: data.website.to }, query);
  assertWindow({ from: data.studio.from, to: data.studio.to }, query);
  assertWindow(data.window, query);
  return data;
}

export async function readFeedbackSummary(
  token: string,
  query: AdminRangeQuery,
  signal: AbortSignal,
): Promise<FeedbackSummaryV2> {
  const data = await adminRead(
    token,
    "feedback/summary",
    feedbackSummaryQueryString(query),
    signal,
    parseFeedbackSummary,
  );
  assertWindow(data.window, query);
  if (data.bucket !== query.bucket) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}

// ----- Avatar catalog admin (provider_ref is admin-only; error bodies are reduced to a code) -----
async function avatarRequest(
  token: string,
  path: string,
  method: "GET" | "POST" | "PUT",
  signal: AbortSignal,
  write?: { body: unknown; key: string },
): Promise<unknown> {
  if (!hasPlatformClaim(token)) throw new AvatarApiError(403);
  signal.throwIfAborted();
  let response: Response;
  try {
    response = await fetch(`${adminBase()}/platform-admin/${path}`, {
      method,
      signal,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Livento-Client": "web",
        ...(write ? { "Content-Type": "application/json", "Idempotency-Key": write.key } : {}),
      },
      ...(write ? { body: JSON.stringify(write.body) } : {}),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new AvatarApiError(0);
  }
  if (!response.ok) {
    let code = "";
    let fields: Partial<Record<AvatarErrorField, string>> = {};
    try {
      const body: unknown = await response.json();
      const error =
        body && typeof body === "object" && !Array.isArray(body)
          ? (body as { error?: unknown }).error
          : null;
      if (error && typeof error === "object" && !Array.isArray(error)) {
        const raw = (error as { code?: unknown }).code;
        if (typeof raw === "string") code = raw;
        const rawFields = (error as { fields?: unknown }).fields;
        if (rawFields && typeof rawFields === "object" && !Array.isArray(rawFields)) {
          const entries = Object.entries(rawFields);
          if (
            entries.every(
              ([name, value]) =>
                (avatarErrorFields as readonly string[]).includes(name) &&
                typeof value === "string" &&
                /^[A-Z][A-Z0-9_]{2,63}$/.test(value),
            )
          )
            fields = Object.fromEntries(entries) as Partial<Record<AvatarErrorField, string>>;
        }
      }
    } catch {
      // Body is optional; the status alone decides the message.
    }
    throw new AvatarApiError(response.status, code, fields);
  }
  return response.json();
}
const avatarPath = (id: string) => {
  if (!isAvatarUUID(id)) throw new Error("INVALID_AVATAR_ID");
  return `avatars/${id.toLowerCase()}`;
};
export type AvatarListFilter = "" | "active" | "hidden" | "retired" | "all";
export async function readAvatars(
  token: string,
  signal: AbortSignal,
  status: AvatarListFilter = "",
) {
  if (!isVerifiedReadRoute("avatars")) throw new AvatarApiError(404);
  if (!["", "active", "hidden", "retired", "all"].includes(status))
    throw new Error("INVALID_AVATAR_LIST_FILTER");
  const path = status ? `avatars?status=${encodeURIComponent(status)}` : "avatars";
  return parseAvatarList(await avatarRequest(token, path, "GET", signal));
}
export async function readLemonSliceAgent(token: string, agentId: string, signal: AbortSignal) {
  if (!avatarAgentPattern.test(agentId)) throw new Error("INVALID_AGENT_ID");
  const agent = parseLemonSliceAgent(
    await avatarRequest(
      token,
      `avatars/lemonslice-agent?agent_id=${encodeURIComponent(agentId)}`,
      "GET",
      signal,
    ),
  );
  if (agent.agent_id !== agentId) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return agent;
}
export async function readAvatar(token: string, id: string, signal: AbortSignal) {
  const detail = parseAvatarDetail(await avatarRequest(token, avatarPath(id), "GET", signal));
  if (detail.avatar.id !== id.toLowerCase()) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return detail;
}
export async function createAvatar(
  token: string,
  body: AvatarWriteBody,
  key: string,
  signal: AbortSignal,
) {
  const avatar = parseAvatarEnvelope(
    await avatarRequest(token, "avatars", "POST", signal, { body, key }),
  );
  if (avatar.slug !== body.slug) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return avatar;
}
export async function updateAvatar(
  token: string,
  id: string,
  body: AvatarWriteBody,
  key: string,
  signal: AbortSignal,
) {
  const avatar = parseAvatarEnvelope(
    await avatarRequest(token, avatarPath(id), "PUT", signal, { body, key }),
  );
  if (avatar.id !== id.toLowerCase()) throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return avatar;
}
export async function setAvatarStatus(
  token: string,
  id: string,
  body: AvatarStatusBody,
  key: string,
  signal: AbortSignal,
) {
  const avatar = parseAvatarEnvelope(
    await avatarRequest(token, `${avatarPath(id)}/status`, "POST", signal, { body, key }),
  );
  if (avatar.id !== id.toLowerCase() || avatar.status !== body.status)
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return avatar;
}
export async function readAdminTenantCosts(
  token: string,
  query: TenantCostsQuery,
  signal: AbortSignal,
): Promise<AdminTenantCosts> {
  const data = await adminRead(
    token,
    "costs/tenants",
    operationalQueryString(query),
    signal,
    parseAdminTenantCosts,
  );
  assertWindow(data.window, query);
  assertPage(data, query);
  return data;
}
