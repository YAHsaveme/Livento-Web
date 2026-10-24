import type { LiventoApi } from "../../api";
import { ApiError } from "../../api/errors";
import type { MerchantDraftInput, MerchantPreparation } from "../../types";

// A save that was sent but not confirmed (the answer was lost, a timeout, a 5xx) must be retried as
// the very same request: same key, same version, same parts. The server then replays what it already
// committed instead of answering "stale". Only an opaque key and a fingerprint of the request are
// kept, never the script text.
export interface PendingSaveStore {
  get(name: string): { fingerprint: string; key: string } | undefined;
  set(name: string, value: { fingerprint: string; key: string }): void;
  delete(name: string): void;
}

const memory = new Map<string, { fingerprint: string; key: string }>();
const PREFIX = "livento:pending-script-save:v1:";
export const browserPendingSaves: PendingSaveStore = {
  get(name) {
    try {
      const raw = window.sessionStorage.getItem(PREFIX + name);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through to memory */
    }
    return memory.get(name);
  },
  set(name, value) {
    memory.set(name, value);
    try {
      window.sessionStorage.setItem(PREFIX + name, JSON.stringify(value));
    } catch {
      /* memory still keeps it for this page */
    }
  },
  delete(name) {
    memory.delete(name);
    try {
      window.sessionStorage.removeItem(PREFIX + name);
    } catch {
      /* nothing stored */
    }
  },
};

function fingerprint(draft: MerchantDraftInput): string {
  const text = JSON.stringify([draft.expected_version_id, draft.parts]);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++)
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193) >>> 0;
  return `${text.length}:${hash.toString(16)}`;
}

// Only a clear "no" ends the pending request. Lost connection, timeout, 408, 429 and 5xx may have
// committed on the server, so the same request is kept for the next try.
const isHardFailure = (error: unknown) =>
  error instanceof ApiError &&
  error.status >= 400 &&
  error.status < 500 &&
  ![408, 429].includes(error.status);

// Structured save (parts with ids) when the flag is on and every draft has parts; otherwise the
// whole-text save older servers know. Structured saves go one product at a time, and each one that
// lands is handed to onSaved at once: if a later product fails, the screen already holds the new
// version of the earlier ones, so saving again never sends their old version id.
export async function saveScriptDrafts(
  api: Pick<LiventoApi, "saveMerchantPreparationDrafts" | "saveMerchantPreparationParts">,
  tenantID: string,
  sessionID: string,
  drafts: MerchantDraftInput[],
  structured: boolean,
  newKey: () => string = () => crypto.randomUUID(),
  onSaved?: (preparation: MerchantPreparation) => void,
  pending: PendingSaveStore = browserPendingSaves,
): Promise<MerchantPreparation> {
  if (!structured || drafts.some((draft) => !draft.expected_version_id || !draft.parts?.length))
    return api.saveMerchantPreparationDrafts(tenantID, sessionID, drafts);
  let latest: MerchantPreparation | undefined;
  const saved: string[] = [];
  for (const draft of drafts) {
    const name = draft.product_name || "Sản phẩm";
    const slot = `${tenantID}:${sessionID}:${draft.product_id}`;
    const print = fingerprint(draft);
    const earlier = pending.get(slot);
    // Same request as the unconfirmed one: same key. Changed since then: a new request, a new key.
    const key = earlier?.fingerprint === print ? earlier.key : newKey();
    pending.set(slot, { fingerprint: print, key });
    try {
      latest = await api.saveMerchantPreparationParts(tenantID, sessionID, draft.product_id, {
        expected_version_id: draft.expected_version_id!,
        parts: draft.parts!,
        idempotency_key: key,
      });
    } catch (error) {
      if (isHardFailure(error)) pending.delete(slot);
      if (!saved.length) throw error;
      throw new Error(`Đã lưu ${saved.join(", ")}; ${name} chưa lưu được.`, { cause: error });
    }
    pending.delete(slot);
    saved.push(name);
    onSaved?.(latest);
  }
  return latest as MerchantPreparation;
}
