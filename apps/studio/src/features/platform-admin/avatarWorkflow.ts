import {
  avatarOutcomeUncertain,
  type Avatar,
  type AvatarStatusBody,
  type AvatarWriteBody,
} from "./avatarContracts.ts";

export type AvatarOperation =
  | { kind: "create"; body: AvatarWriteBody }
  | { kind: "update"; id: string; body: AvatarWriteBody }
  | { kind: "status"; id: string; body: AvatarStatusBody };

export interface AvatarWriteApi {
  create: (body: AvatarWriteBody, key: string, signal: AbortSignal) => Promise<Avatar>;
  update: (id: string, body: AvatarWriteBody, key: string, signal: AbortSignal) => Promise<Avatar>;
  setStatus: (
    id: string,
    body: AvatarStatusBody,
    key: string,
    signal: AbortSignal,
  ) => Promise<Avatar>;
}

// One workflow per mounted editor. Every user action gets a fresh Idempotency-Key; pressing save
// again with the same content after an unknown outcome (network, timeout, 5xx, 429) reuses the key
// so the server replays the stored result instead of writing twice. A definite answer (success or
// a 4xx rejection) ends the operation, and the next attempt gets a new key.
export function createAvatarWorkflow(
  api: AvatarWriteApi,
  guard: () => void,
  newKey: () => string = () => crypto.randomUUID(),
) {
  let pending: { fingerprint: string; key: string } | null = null;
  let busy = false;
  return {
    get pendingKey() {
      return pending?.key ?? "";
    },
    async submit(op: AvatarOperation, signal: AbortSignal): Promise<Avatar> {
      guard();
      if (busy) throw new Error("AVATAR_BUSY");
      const fingerprint = JSON.stringify(op);
      const key = pending?.fingerprint === fingerprint ? pending.key : newKey();
      pending = { fingerprint, key };
      busy = true;
      try {
        const saved =
          op.kind === "create"
            ? await api.create(op.body, key, signal)
            : op.kind === "update"
              ? await api.update(op.id, op.body, key, signal)
              : await api.setStatus(op.id, op.body, key, signal);
        pending = null;
        return saved;
      } catch (error) {
        if (!avatarOutcomeUncertain(error)) pending = null;
        throw error;
      } finally {
        busy = false;
      }
    },
  };
}
