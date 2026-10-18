import {
  isSupportUUID,
  supportPriorities,
  supportStatuses,
  type SupportStatus,
  type SupportPriority,
} from "./supportContracts.ts";
export interface SupportFilters {
  status?: SupportStatus;
  priority?: SupportPriority;
  assignee?: string;
  requester_id?: string;
  tenant_id?: string;
}
export interface SupportPagination {
  limit: number;
  offset: number;
}
export type SupportQuery = SupportPagination & SupportFilters;
const filterKeys = ["status", "priority", "assignee", "requester_id", "tenant_id"];
function build(query: object, keys: string[], paged: boolean): string {
  if (
    !query ||
    typeof query !== "object" ||
    Array.isArray(query) ||
    Object.keys(query).some((k) => !keys.includes(k))
  )
    throw new Error("INVALID_SUPPORT_QUERY");
  const q = query as Record<string, unknown>;
  if (
    paged &&
    (!Number.isSafeInteger(q.limit) ||
      Number(q.limit) < 1 ||
      Number(q.limit) > 100 ||
      !Number.isSafeInteger(q.offset) ||
      Number(q.offset) < 0 ||
      Number(q.offset) > 10000)
  )
    throw new Error("INVALID_SUPPORT_QUERY");
  const params = new URLSearchParams();
  for (const key of keys) {
    const v = q[key];
    if (v === undefined && !Object.hasOwn(q, key)) continue;
    if (
      (key === "status" && !supportStatuses.includes(v as SupportStatus)) ||
      (key === "priority" && !supportPriorities.includes(v as SupportPriority)) ||
      (["assignee", "requester_id", "tenant_id"].includes(key) && !isSupportUUID(v))
    )
      throw new Error("INVALID_SUPPORT_QUERY");
    if (v === undefined || v === null) throw new Error("INVALID_SUPPORT_QUERY");
    params.set(key, String(v));
  }
  return params.toString();
}
export const supportQueryString = (q: SupportQuery): string =>
  build(q, ["limit", "offset", ...filterKeys], true);
export const supportSummaryQueryString = (q: SupportFilters): string => build(q, filterKeys, false);
export const supportHistoryQueryString = (q: SupportPagination): string =>
  build(q, ["limit", "offset"], true);
