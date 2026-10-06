// Pending-command persistence (A2). Only bounded OPAQUE command ids are kept, per
// user/workspace/session/generation. They are a pointer to look the outcome up in the durable
// audit after a reload; they are never an outcome, never a credential, and are NEVER
// re-submitted automatically (nothing here can send a command).

export const PENDING_PREFIX = "livento.p021.pending.v1:";
export const MAX_PENDING = 5;
const ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
const COMMANDS = new Set(["hold", "resume", "interrupt", "end", "emergency_end"]);

export interface PendingCommand {
  command_id: string;
  command: string;
}

export interface PendingContext {
  userID: string;
  tenantID: string;
  sessionID: string;
  generation: string;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem"> &
  Partial<Pick<Storage, "length" | "key">>;

const keyOf = (c: PendingContext) =>
  `${PENDING_PREFIX}${[c.userID, c.tenantID, c.sessionID, c.generation].map(encodeURIComponent).join(":")}`;

function read(store: Store, key: string): PendingCommand[] {
  try {
    const parsed: unknown = JSON.parse(store.getItem(key) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (p): p is PendingCommand =>
          typeof p?.command_id === "string" &&
          ID_PATTERN.test(p.command_id) &&
          typeof p.command === "string" &&
          COMMANDS.has(p.command),
      )
      .map((p) => ({ command_id: p.command_id, command: p.command }))
      .slice(-MAX_PENDING);
  } catch {
    return [];
  }
}

export function listPending(store: Store, ctx: PendingContext): PendingCommand[] {
  if (!ctx.userID) return [];
  return read(store, keyOf(ctx));
}

export function addPending(store: Store, ctx: PendingContext, item: PendingCommand): void {
  if (!ctx.userID || !ID_PATTERN.test(item.command_id) || !COMMANDS.has(item.command)) return;
  const key = keyOf(ctx);
  const items = read(store, key).filter((p) => p.command_id !== item.command_id);
  items.push({ command_id: item.command_id, command: item.command });
  try {
    store.setItem(key, JSON.stringify(items.slice(-MAX_PENDING)));
  } catch {
    // storage unavailable: the id is simply not remembered
  }
}

// Last confirmed binding (generation + outcomes capability) of a stream, so a reload while the
// Runtime is down can still read the durable facade. It is only a pointer: the server still
// validates the generation (409 stale_generation answers with the current one).
export const BINDING_PREFIX = "livento.p021.binding.v1:";
const GEN_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;
export interface Binding {
  generation: string;
}
type BindingContext = Pick<PendingContext, "userID" | "tenantID" | "sessionID">;
const bindingKey = (c: BindingContext) =>
  `${BINDING_PREFIX}${[c.userID, c.tenantID, c.sessionID].map(encodeURIComponent).join(":")}`;

export function saveBinding(store: Store, ctx: BindingContext, binding: Binding): void {
  if (!ctx.userID || !GEN_PATTERN.test(binding.generation)) return;
  try {
    store.setItem(bindingKey(ctx), JSON.stringify({ generation: binding.generation }));
  } catch {
    // ignore
  }
}

export function forgetBinding(store: Store, ctx: BindingContext): void {
  try {
    store.removeItem(bindingKey(ctx));
  } catch {
    // ignore
  }
}

export function loadBinding(store: Store, ctx: BindingContext): Binding | null {
  if (!ctx.userID) return null;
  try {
    const g: unknown = JSON.parse(store.getItem(bindingKey(ctx)) ?? "null")?.generation;
    return typeof g === "string" && GEN_PATTERN.test(g) ? { generation: g } : null;
  } catch {
    return null;
  }
}

// Clear every pending/binding entry except (optionally) the current context's. Used on
// logout (keep = undefined) and on workspace/session/generation change.
export function clearPending(store: Store, keep?: PendingContext): void {
  try {
    const keepKeys = keep ? [keyOf(keep), bindingKey(keep)] : [];
    const drop: string[] = [];
    for (let i = 0; i < (store.length ?? 0); i++) {
      const k = store.key?.(i);
      if (
        k &&
        (k.startsWith(PENDING_PREFIX) || k.startsWith(BINDING_PREFIX)) &&
        !keepKeys.includes(k)
      )
        drop.push(k);
    }
    for (const k of drop) store.removeItem(k);
  } catch {
    // ignore
  }
}
