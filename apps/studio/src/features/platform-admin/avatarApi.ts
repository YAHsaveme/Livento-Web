import {
  createAvatar,
  readAvatar,
  readAvatars,
  setAvatarStatus,
  updateAvatar,
  type AvatarListFilter,
} from "./client.ts";
import type { Avatar, AvatarDetail } from "./avatarContracts.ts";
import type { AvatarWriteApi } from "./avatarWorkflow.ts";

export interface AvatarApi extends AvatarWriteApi {
  list: (signal: AbortSignal, status?: AvatarListFilter) => Promise<Avatar[]>;
  read: (id: string, signal: AbortSignal) => Promise<AvatarDetail>;
}
export const realAvatarApi = (token: string): AvatarApi => ({
  list: (signal, status) => readAvatars(token, signal, status),
  read: (id, signal) => readAvatar(token, id, signal),
  create: (body, key, signal) => createAvatar(token, body, key, signal),
  update: (id, body, key, signal) => updateAvatar(token, id, body, key, signal),
  setStatus: (id, body, key, signal) => setAvatarStatus(token, id, body, key, signal),
});
