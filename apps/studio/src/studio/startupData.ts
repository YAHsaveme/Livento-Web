// M7 7.2: Studio start-up data is split in two.
// Essential (workspace, members, hosts, streams) decides whether Studio can open at all.
// Optional (moderation, budget, integrations, analytics) can fail on its own: the failing part shows
// its own "Chưa tải được ... / Thử lại" card and the rest of Studio keeps working.
import type { LiventoApi } from "../api";
import type { RealtimeConnectionState } from "../types";

export type OptionalKey = "moderation" | "budget" | "integrations";

export const optionalLabels = {
  moderation: "hàng chờ duyệt bình luận",
  budget: "số liệu sử dụng và ngân sách",
  integrations: "danh sách kênh bán",
  analytics: "số liệu thống kê",
} as const;

type OptionalApi = Pick<
  LiventoApi,
  "listModerationQueue" | "getBudgetSummary" | "listPlatformIntegrations"
>;

type Queue = Awaited<ReturnType<OptionalApi["listModerationQueue"]>>;
type Budget = Awaited<ReturnType<OptionalApi["getBudgetSummary"]>>;
type Integrations = Awaited<ReturnType<OptionalApi["listPlatformIntegrations"]>>;

export interface OptionalStartup {
  queue?: Queue;
  budget?: Budget;
  integrations?: Integrations;
  failed: OptionalKey[];
}

// Never rejects: an optional read that fails is reported in `failed`, not thrown.
export async function loadOptionalStartup(
  api: OptionalApi,
  tenantID: string,
  only: OptionalKey[] = ["moderation", "budget", "integrations"],
): Promise<OptionalStartup> {
  const wants = (key: OptionalKey) => only.includes(key);
  const [queue, budget, integrations] = await Promise.allSettled([
    wants("moderation") ? api.listModerationQueue(tenantID) : Promise.reject(new Error("skip")),
    wants("budget") ? api.getBudgetSummary(tenantID) : Promise.reject(new Error("skip")),
    wants("integrations")
      ? api.listPlatformIntegrations(tenantID)
      : Promise.reject(new Error("skip")),
  ]);
  const result: OptionalStartup = { failed: [] };
  if (queue.status === "fulfilled") result.queue = queue.value;
  else if (wants("moderation")) result.failed.push("moderation");
  if (budget.status === "fulfilled") result.budget = budget.value;
  else if (wants("budget")) result.failed.push("budget");
  if (integrations.status === "fulfilled") result.integrations = integrations.value;
  else if (wants("integrations")) result.failed.push("integrations");
  return result;
}

// Shown only when the live event feed drops while Studio itself is alive; the broadcast does not
// depend on this feed and the feed reconnects by itself.
export function realtimeLossNotice(
  state: RealtimeConnectionState,
  mode: string,
  ready: boolean,
): string {
  if (!ready || mode === "mock") return "";
  if (state !== "reconnecting" && state !== "error") return "";
  return "Mất kết nối cập nhật trực tiếp. Phiên phát vẫn đang chạy; Studio đang tự nối lại và một số cập nhật có thể đến chậm.";
}
