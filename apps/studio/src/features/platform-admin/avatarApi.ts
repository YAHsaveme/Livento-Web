import {
  createAvatar,
  readAdminMerchants,
  readLemonSliceAgent,
  readAvatar,
  readAvatars,
  setAvatarStatus,
  updateAvatar,
  type AvatarListFilter,
} from "./client.ts";
import type { Avatar, AvatarDetail } from "./avatarContracts.ts";
import type { AvatarWriteApi } from "./avatarWorkflow.ts";
import type { LemonSliceAgent } from "./avatarQuickAdd.ts";

export interface AvatarWorkspace {
  id: string;
  name: string | null;
  customers: number;
}
export interface AvatarApi extends AvatarWriteApi {
  list: (signal: AbortSignal, status?: AvatarListFilter) => Promise<Avatar[]>;
  read: (id: string, signal: AbortSignal) => Promise<AvatarDetail>;
  workspaces: (signal: AbortSignal, search?: string) => Promise<AvatarWorkspace[]>;
  lookupAgent: (agentId: string, signal: AbortSignal) => Promise<LemonSliceAgent>;
}
// The admin workspace list is windowed (max 366 days) and capped at 100 rows, newest first; a search narrows it.
export const realAvatarApi = (token: string): AvatarApi => ({
  list: (signal, status) => readAvatars(token, signal, status),
  read: (id, signal) => readAvatar(token, id, signal),
  lookupAgent: (agentId, signal) => readLemonSliceAgent(token, agentId, signal),
  workspaces: async (signal, search) => {
    const to = new Date();
    const from = new Date(to.getTime() - 365 * 86_400_000);
    const page = await readAdminMerchants(
      token,
      {
        from: from.toISOString(),
        to: to.toISOString(),
        bucket: "month",
        limit: 100,
        offset: 0,
        search: search?.trim() || undefined,
      },
      signal,
    );
    return page.items.map(({ id, name, customers }) => ({ id, name, customers }));
  },
  create: (body, key, signal) => createAvatar(token, body, key, signal),
  update: (id, body, key, signal) => updateAvatar(token, id, body, key, signal),
  setStatus: (id, body, key, signal) => setAvatarStatus(token, id, body, key, signal),
});
