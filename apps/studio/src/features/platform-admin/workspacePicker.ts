export interface WorkspaceChoice {
  id: string;
  name: string | null;
  customers: number;
  created_at?: string;
}

const uuidRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isWorkspaceUuid = (v: string) => uuidRE.test(v.trim());
export const shortWorkspaceId = (id: string) => `${id.slice(0, 8)}…`;
export const workspaceName = (w: Pick<WorkspaceChoice, "name">) =>
  w.name?.trim() || "Không gian làm việc chưa đặt tên";
export const selectedWorkspaceText = (id: string, known?: WorkspaceChoice | null) =>
  `Đã chọn: ${known ? workspaceName(known) : "Không gian làm việc"} (${shortWorkspaceId(id)})`;

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

// The admin list only searches customers server-side, so names and id fragments are matched here.
export function filterWorkspaces(items: WorkspaceChoice[], query: string): WorkspaceChoice[] {
  const q = fold(query.trim());
  if (!q) return items;
  return items.filter((w) => fold(workspaceName(w)).includes(q) || w.id.toLowerCase().includes(q));
}

export function mergeWorkspaces(...lists: WorkspaceChoice[][]): WorkspaceChoice[] {
  const seen = new Set<string>();
  return lists.flat().filter((w) => !seen.has(w.id) && !!seen.add(w.id));
}
