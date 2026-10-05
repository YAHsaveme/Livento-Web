import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../api";
import {
  applyError,
  applySuccess,
  classifyError,
  contextKey,
  initialView,
  viewFor,
  type OutcomesView,
} from "./availability";
import {
  isUnresolved,
  sendingView,
  unknownView,
  viewFromRecord,
  viewFromResponse,
  type CommandView,
} from "./commandView";
import { createFence, identityMatches, type FenceContext } from "./fence";
import { addPending, clearPending, listPending } from "./pendingCommands";
import type { ExecutionCommandResponse } from "../../types";

// Commands whose result is not final: looked up again on refresh/focus/manual check.

// P0-FB-021 W1. Reads the durable outcome and the command audit for ONE context
// (workspace/session/generation). Every read goes through a fence: a delayed response from
// another context, or an older request of this one, never paints. Pure rules live in
// availability.ts / fence.ts and are unit tested.
export function useMerchantOutcomes(opts: {
  enabled: boolean;
  tenantID: string;
  sessionID: string;
  generation: string | undefined;
  reloadKey?: string;
  // The shown generation is old: the caller adopts `current` (when the API gave it) or
  // re-reads the execution state (never retargets a command).
  onStaleGeneration?: (current?: string) => void;
}) {
  const { enabled, tenantID, sessionID, generation, reloadKey, onStaleGeneration } = opts;
  const active = enabled && Boolean(tenantID && sessionID && generation);
  const key = contextKey(tenantID, sessionID, generation ?? "");
  const keyRef = useRef(key);
  keyRef.current = key;
  const [stored, setStored] = useState<OutcomesView>(() => initialView(key));
  const [commandViews, setCommandViews] = useState<{ key: string; views: CommandView[] }>({
    key,
    views: [],
  });
  const outcomesFence = useRef(createFence()).current;
  // One fence per command id so recovering several ids never cancels one another.
  const commandFences = useRef(new Map<string, ReturnType<typeof createFence>>()).current;
  const ctx: FenceContext = useMemo(
    () => ({ tenantID, sessionID, generation: generation ?? "" }),
    [tenantID, sessionID, generation],
  );
  const view = viewFor(stored, key);
  const commands = commandViews.key === key ? commandViews.views : [];
  const commandsRef = useRef(commands);
  commandsRef.current = commands;

  const load = useCallback(() => {
    if (!active) return;
    const token = outcomesFence.begin(ctx);
    api
      .getMerchantOutcomes(ctx.tenantID, ctx.sessionID, ctx.generation, token.signal)
      .then((data) => {
        if (!outcomesFence.isCurrent(token)) return;
        // A body for another identity is never painted (business_session_id must equal the
        // Studio stream id).
        setStored((v) =>
          identityMatches(data.identity, token.ctx)
            ? applySuccess(viewFor(v, key), data)
            : applyError(viewFor(v, key), { code: "IDENTITY_MISMATCH" }),
        );
      })
      .catch((error: unknown) => {
        if (!outcomesFence.isCurrent(token)) return;
        setStored((v) => applyError(viewFor(v, key), error));
        if (classifyError(error) === "stale_generation") {
          const cur = (error as { data?: { current_generation?: unknown } }).data
            ?.current_generation;
          onStaleGeneration?.(typeof cur === "string" ? cur : undefined);
        }
      });
  }, [active, ctx, key, outcomesFence, onStaleGeneration]);

  // A callback issued in another context (a late command completion) must not touch this one.
  const upsert = useCallback((next: CommandView, forKey: string) => {
    if (keyRef.current !== forKey) return;
    setCommandViews((prev) => {
      const base = prev.key === forKey ? prev.views : [];
      return { key: forKey, views: [...base.filter((v) => v.id !== next.id), next].slice(-5) };
    });
  }, []);

  // Look one command up in the durable audit. Never sends or retries a command.
  const lookupCommand = useCallback(
    (id: string, command: string) => {
      if (!active) return;
      let fence = commandFences.get(id);
      if (!fence) commandFences.set(id, (fence = createFence()));
      const token = fence.begin(ctx);
      const f = fence;
      api
        .getMerchantCommandOutcome(ctx.tenantID, ctx.sessionID, id, ctx.generation, token.signal)
        .then((record) => {
          if (!f.isCurrent(token)) return;
          // The audit row must be THIS command: same id, same command (when named), same identity.
          if (
            !identityMatches(record.identity, token.ctx) ||
            record.command_id !== id ||
            (record.command !== null && record.command !== command)
          )
            return upsert(unknownView(id, command), key);
          upsert(viewFromRecord(record, command), key);
        })
        .catch((error: unknown) => {
          if (!f.isCurrent(token)) return;
          const kind = classifyError(error);
          upsert(
            {
              ...unknownView(id, command),
              state: kind === "unavailable" ? "unavailable" : "unknown",
            },
            key,
          );
        });
    },
    [active, commandFences, ctx, key, upsert],
  );

  const userID = api.userID;
  const pendingCtx = useMemo(
    () => ({ userID, tenantID, sessionID, generation: generation ?? "" }),
    [userID, tenantID, sessionID, generation],
  );
  const store = typeof window === "undefined" ? undefined : window.sessionStorage;

  // Refresh / focus / manual retry: durable outcome AND every unresolved command.
  const refreshAll = useCallback(() => {
    load();
    const shown = new Set(commandsRef.current.map((c) => c.id));
    for (const c of commandsRef.current) if (isUnresolved(c.state)) lookupCommand(c.id, c.command);
    // Ids persisted by OTHER entry points (live Stop/Emergency, runtime Stop, Interrupt) after
    // this hook mounted: re-scan the store so they get a row and a read-only lookup.
    for (const p of store ? listPending(store, pendingCtx) : [])
      if (!shown.has(p.command_id)) lookupCommand(p.command_id, p.command);
  }, [load, lookupCommand, store, pendingCtx]);

  const loadRef = useRef(load);
  loadRef.current = load;
  const lookupRef = useRef(lookupCommand);
  lookupRef.current = lookupCommand;

  // Identity/generation change ONLY: reset, drop other contexts' pending ids, re-read durable
  // authority and recover every retained command id (read-only).
  useEffect(() => {
    if (!active) return;
    setStored(initialView(key));
    if (store) clearPending(store, pendingCtx);
    loadRef.current();
    for (const p of store ? listPending(store, pendingCtx) : [])
      lookupRef.current(p.command_id, p.command);
    return () => {
      outcomesFence.cancel();
      for (const f of commandFences.values()) f.cancel();
      commandFences.clear();
    };
  }, [active, key, outcomesFence, commandFences, pendingCtx, store]);

  // A runtime/reload key change re-reads but NEVER clears retained facts of the same identity:
  // a failed durable read after Runtime loss keeps the confirmed terminal, marked stale.
  const prevReloadKey = useRef(reloadKey);
  useEffect(() => {
    if (prevReloadKey.current === reloadKey) return;
    prevReloadKey.current = reloadKey;
    if (active) loadRef.current();
  }, [reloadKey, active]);

  // Re-read on focus / becoming visible.
  useEffect(() => {
    if (!active || typeof document === "undefined") return;
    const onVisible = () => document.visibilityState !== "hidden" && refreshAll();
    window.addEventListener("focus", refreshAll);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", refreshAll);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, refreshAll]);

  return {
    view,
    commands,
    key,
    reload: refreshAll,
    commandSending(id: string, command: string) {
      if (store) addPending(store, pendingCtx, { command_id: id, command });
      upsert(sendingView(id, command), key);
    },
    commandResult(id: string, result: ExecutionCommandResponse, command: string) {
      upsert(
        viewFromResponse(id, result, {
          tenantID: ctx.tenantID,
          sessionID: ctx.sessionID,
          generation: ctx.generation,
          command,
        }),
        key,
      );
    },
    commandUnknown(id: string, command: string) {
      upsert(unknownView(id, command), key);
      lookupCommand(id, command);
    },
    lookupCommand,
  };
}
