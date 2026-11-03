import {
  byokAvatarFlag,
  parseAvatar,
  parseAvatarList,
  parseCheck,
  parseConnection,
  parseConnectionList,
  parseDeleted,
  parseRetired,
} from "../features/avatar-connections/adapter";
import type {
  AvatarConnection,
  ByokAvatar,
  CheckResult,
  ConnectionList,
  CreateAvatarBody,
  CreateConnectionBody,
  DeleteResult,
  PatchAvatarBody,
} from "../features/avatar-connections/types";
import { ApiError } from "./errors";
import type { ApiTransport } from "./transport";

// "Kết nối avatar riêng". Never a demo fallback; a malformed answer is an error. Flag off: every
// method refuses before touching the transport (no network call). The API key travels only in
// the body of createAvatarConnection and is never logged or stored here.
export function createAvatarConnectionsApi(
  transport: ApiTransport,
  isOn: () => boolean = byokAvatarFlag,
) {
  const base = (tenantID: string) => `/workspaces/${encodeURIComponent(tenantID)}/ai-runtime`;
  const call = <T>(
    tenantID: string,
    path: string,
    options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
  ): Promise<T> => {
    if (!isOn())
      return Promise.reject(
        new ApiError("Tính năng avatar riêng chưa được bật.", "BYOK_AVATAR_DISABLED", 404),
      );
    return transport.request<unknown>(`${base(tenantID)}${path}`, {
      ...options,
      fallbackOnError: false,
      optional: true,
    }) as Promise<T>;
  };
  const id = encodeURIComponent;
  return {
    async getAvatarConnections(tenantID: string, signal?: AbortSignal): Promise<ConnectionList> {
      return parseConnectionList(await call<unknown>(tenantID, "/avatar-connections", { signal }));
    },
    async createAvatarConnection(
      tenantID: string,
      body: CreateConnectionBody,
    ): Promise<AvatarConnection> {
      return parseConnection(
        await call<unknown>(tenantID, "/avatar-connections", { method: "POST", body }),
      );
    },
    async checkAvatarConnection(tenantID: string, connectionID: string): Promise<CheckResult> {
      return parseCheck(
        await call<unknown>(tenantID, `/avatar-connections/${id(connectionID)}/check`, {
          method: "POST",
        }),
      );
    },
    async deleteAvatarConnection(tenantID: string, connectionID: string): Promise<DeleteResult> {
      return parseDeleted(
        await call<unknown>(tenantID, `/avatar-connections/${id(connectionID)}`, {
          method: "DELETE",
        }),
      );
    },
    async getByokAvatars(tenantID: string, signal?: AbortSignal): Promise<ByokAvatar[]> {
      return parseAvatarList(await call<unknown>(tenantID, "/byok-avatars", { signal }));
    },
    async createByokAvatar(tenantID: string, body: CreateAvatarBody): Promise<ByokAvatar> {
      return parseAvatar(await call<unknown>(tenantID, "/byok-avatars", { method: "POST", body }));
    },
    async patchByokAvatar(
      tenantID: string,
      avatarID: string,
      body: PatchAvatarBody,
    ): Promise<ByokAvatar> {
      return parseAvatar(
        await call<unknown>(tenantID, `/byok-avatars/${id(avatarID)}`, {
          method: "PATCH",
          body,
        }),
      );
    },
    async deleteByokAvatar(tenantID: string, avatarID: string) {
      return parseRetired(
        await call<unknown>(tenantID, `/byok-avatars/${id(avatarID)}`, { method: "DELETE" }),
      );
    },
  };
}
