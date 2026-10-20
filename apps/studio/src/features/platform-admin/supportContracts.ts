import { isAdminTimestamp } from "./contracts.ts";

export const supportStatuses = ["new", "open", "pending", "resolved", "closed"] as const;
export const supportPriorities = ["low", "normal", "high", "urgent"] as const;
export const supportCategories = [
  "product",
  "livestream",
  "ai_quality",
  "billing",
  "usability",
  "support",
  "other",
] as const;
export const supportResolutionCodes = [
  "",
  "solved",
  "duplicate",
  "unable_to_reproduce",
  "customer_confirmed",
  "other",
] as const;
export type SupportStatus = (typeof supportStatuses)[number];
export type SupportPriority = (typeof supportPriorities)[number];
export type SupportCategory = (typeof supportCategories)[number];
export type SupportResolutionCode = (typeof supportResolutionCodes)[number];
export interface SupportQueueItem {
  id: string;
  requester_id: string;
  tenant_id: string | null;
  category: SupportCategory;
  status: SupportStatus;
  priority: SupportPriority;
  assignee: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}
export interface SupportPage {
  availability: "available";
  items: SupportQueueItem[];
  limit: number;
  offset: number;
}
export interface SupportSummary {
  availability: "available";
  total: number;
  new: number;
  open: number;
  pending: number;
  resolved: number;
  closed: number;
}
export interface SupportCase extends Omit<SupportQueueItem, "tenant_id" | "assignee"> {
  tenant_id?: string;
  assignee?: string;
  inquiry_id?: string;
  conversation_id?: string;
  feedback_id?: string;
  title: string;
  summary: string;
  internal_context: string;
  resolution_code: SupportResolutionCode;
  resolution_summary: string;
}
export interface SupportEvent {
  case_id: string;
  version: number;
  kind: "create" | "link" | "assign" | "priority" | "status";
  operator_subject: string;
  status: SupportStatus;
  priority: SupportPriority;
  assignee?: string;
  resolution_code: SupportResolutionCode;
  created_at: string;
}
export interface SupportHistory {
  availability: "available";
  items: SupportEvent[];
  limit: number;
  offset: number;
}
type SupportOrigin = { inquiry_id?: string; conversation_id?: string; feedback_id?: string };
type CommandBase = { purpose: "support_request" };
export type SupportCommand = CommandBase &
  (
    | ({
        action: "create";
        requester_id: string;
        tenant_id?: string;
        category: SupportCategory;
        priority: SupportPriority;
        title: string;
        summary: string;
        internal_context?: string;
      } & SupportOrigin)
    | {
        action: "status";
        expected_version: number;
        status: SupportStatus;
        resolution_code?: SupportResolutionCode;
        resolution_summary?: string;
      }
    | { action: "priority"; expected_version: number; priority: SupportPriority }
    | { action: "assign"; expected_version: number; assignee?: string }
    | ({ action: "link"; expected_version: number } & SupportOrigin)
  );
export interface SupportCommandResult {
  id: string;
  version: number;
  status: SupportStatus;
  updated_at: string;
}

type Validator = (value: unknown) => boolean;
const fail = (): never => {
  throw new Error("INVALID_SUPPORT_PAYLOAD");
};
export function isSupportUUID(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value) &&
    value !== "00000000-0000-0000-0000-000000000000"
  );
}
const member =
  (values: readonly string[]): Validator =>
  (v) =>
    typeof v === "string" && values.includes(v);
const integer =
  (min: number, max = Number.MAX_SAFE_INTEGER): Validator =>
  (v) =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const nullable =
  (check: Validator): Validator =>
  (v) =>
    v === null || check(v);
const text =
  (max: number): Validator =>
  (v) =>
    typeof v === "string" && [...v].length <= max && !/[\p{Cc}\p{Cf}]/u.test(v);
// Command text follows the owner policy. Read metadata remains inert React text, including masked content.
const commandText =
  (max: number, required = false): Validator =>
  (v) =>
    text(max)(v) &&
    typeof v === "string" &&
    v === v.trim() &&
    (!required || v.length > 0) &&
    !/[<>@]|\+?[0-9][0-9 ().-]{6,}[0-9]|bearer\s|password|api[_ -]?key|access[_ -]?token|refresh[_ -]?token|-----BEGIN/i.test(
      v,
    );
function shape<T>(
  value: unknown,
  required: Record<string, Validator>,
  optional: Record<string, Validator> = {},
): T {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(value))
  )
    return fail();
  const v = value as Record<string, unknown>;
  if (
    Object.keys(v).some((key) => !Object.hasOwn(required, key) && !Object.hasOwn(optional, key)) ||
    Object.entries(required).some(([key, check]) => !Object.hasOwn(v, key) || !check(v[key])) ||
    Object.entries(optional).some(([key, check]) => Object.hasOwn(v, key) && !check(v[key]))
  )
    return fail();
  return value as T;
}
const common = {
  id: isSupportUUID,
  requester_id: isSupportUUID,
  category: member(supportCategories),
  status: member(supportStatuses),
  priority: member(supportPriorities),
  version: integer(1),
  created_at: isAdminTimestamp,
  updated_at: isAdminTimestamp,
  resolved_at: nullable(isAdminTimestamp),
};
export function parseSupportQueueItem(v: unknown): SupportQueueItem {
  return shape(v, {
    ...common,
    tenant_id: nullable(isSupportUUID),
    assignee: nullable(isSupportUUID),
  });
}
export function parseSupportCase(v: unknown): SupportCase {
  return shape(
    v,
    {
      ...common,
      title: text(160),
      summary: text(1000),
      internal_context: text(1000),
      resolution_code: member(supportResolutionCodes),
      resolution_summary: text(1000),
    },
    {
      tenant_id: isSupportUUID,
      assignee: isSupportUUID,
      inquiry_id: isSupportUUID,
      conversation_id: isSupportUUID,
      feedback_id: isSupportUUID,
    },
  );
}
export function parseSupportEvent(v: unknown): SupportEvent {
  return shape(
    v,
    {
      case_id: isSupportUUID,
      version: integer(1),
      kind: member(["create", "link", "assign", "priority", "status"]),
      operator_subject: isSupportUUID,
      status: member(supportStatuses),
      priority: member(supportPriorities),
      resolution_code: member(supportResolutionCodes),
      created_at: isAdminTimestamp,
    },
    { assignee: isSupportUUID },
  );
}
function parsePage<T>(
  v: unknown,
  parse: (v: unknown) => T,
): { availability: "available"; items: T[]; limit: number; offset: number } {
  const result = shape<{
    availability: "available";
    items: unknown[];
    limit: number;
    offset: number;
  }>(v, {
    availability: member(["available"]),
    items: Array.isArray,
    limit: integer(1, 100),
    offset: integer(0, 10000),
  });
  if (result.items.length > result.limit) return fail();
  return { ...result, items: result.items.map(parse) };
}
export const parseSupportPage = (v: unknown): SupportPage => {
  const out = parsePage(v, parseSupportQueueItem);
  if (new Set(out.items.map((item) => item.id)).size !== out.items.length) return fail();
  return out;
};
export const parseSupportHistory = (v: unknown): SupportHistory => {
  const out = parsePage(v, parseSupportEvent);
  if (out.items.some((item, index) => index > 0 && item.version <= out.items[index - 1].version))
    return fail();
  return out;
};
export function parseSupportSummary(v: unknown): SupportSummary {
  const out = shape<SupportSummary>(v, {
    availability: member(["available"]),
    total: integer(0),
    new: integer(0),
    open: integer(0),
    pending: integer(0),
    resolved: integer(0),
    closed: integer(0),
  });
  if (out.total !== out.new + out.open + out.pending + out.resolved + out.closed) return fail();
  return out;
}
export function parseSupportCommandResult(v: unknown): SupportCommandResult {
  return shape(v, {
    id: isSupportUUID,
    version: integer(1),
    status: member(supportStatuses),
    updated_at: isAdminTimestamp,
  });
}
export function parseSupportCommand(v: unknown): SupportCommand {
  if (!v || typeof v !== "object" || !("action" in v)) return fail();
  const base = { action: member([v.action as string]), purpose: member(["support_request"]) };
  const version = { ...base, expected_version: integer(0) };
  const origins = {
    inquiry_id: isSupportUUID,
    conversation_id: isSupportUUID,
    feedback_id: isSupportUUID,
  };
  let out: SupportCommand;
  switch (v.action) {
    case "create":
      out = shape(
        v,
        {
          ...base,
          requester_id: isSupportUUID,
          category: member(supportCategories),
          priority: member(supportPriorities),
          title: commandText(160, true),
          summary: commandText(1000, true),
        },
        { ...origins, tenant_id: isSupportUUID, internal_context: commandText(1000) },
      );
      break;
    case "status": {
      const resolved = "status" in v && v.status === "resolved";
      out = shape(v, {
        ...version,
        status: member(supportStatuses),
        ...(resolved
          ? {
              resolution_code: member(supportResolutionCodes.slice(1)),
              resolution_summary: commandText(1000, true),
            }
          : {}),
      });
      break;
    }
    case "priority":
      out = shape(v, { ...version, priority: member(supportPriorities) });
      break;
    case "assign":
      out = shape(v, version, { assignee: (s) => s === "" || isSupportUUID(s) });
      break;
    case "link":
      out = shape(v, version, origins);
      break;
    default:
      return fail();
  }
  const originCount = Object.keys(origins).filter((key) => Object.hasOwn(out, key)).length;
  if (
    originCount > 1 ||
    (out.action === "link" && originCount !== 1) ||
    new TextEncoder().encode(JSON.stringify(out)).length > 4096
  )
    return fail();
  return out;
}
