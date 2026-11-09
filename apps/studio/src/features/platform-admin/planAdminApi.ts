import { adminBase } from "./client.ts";
import { hasPlatformClaim } from "./session.ts";
import {
  PlanApiError,
  conflictPlan,
  parsePlan,
  parsePlanList,
  planCreateBody,
  type AdminPlan,
  type PlanForm,
} from "./planAdminContracts.ts";

/** Everything the plans screen needs; the real client and the preview both implement it. */
export interface PlansApi {
  list(signal: AbortSignal): Promise<AdminPlan[]>;
  create(form: PlanForm): Promise<AdminPlan>;
  /** `patch` holds only the changed fields; the version token is added here. */
  update(plan: AdminPlan, patch: Record<string, unknown>): Promise<AdminPlan>;
}

async function call(
  token: string,
  method: "GET" | "POST" | "PATCH",
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<unknown> {
  if (!hasPlatformClaim(token)) throw new PlanApiError(403);
  const response = await fetch(`${adminBase()}/platform-admin/plans${path}`, {
    method,
    signal,
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Livento-Client": "web",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const parsed: unknown = await response.json().catch(() => null);
    const obj = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    const err =
      obj.error && typeof obj.error === "object" ? (obj.error as Record<string, unknown>) : {};
    throw new PlanApiError(
      response.status,
      typeof err.code === "string" ? err.code : "",
      typeof err.field === "string" ? err.field : "",
      response.status === 409 ? conflictPlan(parsed) : null,
    );
  }
  return response.json();
}

export function createPlansApi(token: string): PlansApi {
  return {
    async list(signal) {
      return parsePlanList(await call(token, "GET", "", undefined, signal));
    },
    async create(form) {
      return parsePlan(await call(token, "POST", "", planCreateBody(form)));
    },
    async update(plan, patch) {
      return parsePlan(
        await call(token, "PATCH", `/${encodeURIComponent(plan.code)}`, {
          ...patch,
          expected_updated_at: plan.updated_at,
        }),
      );
    },
  };
}
