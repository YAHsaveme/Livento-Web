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
  sendingView,
  unknownView,
  viewFromRecord,
  viewFromResponse,
  type CommandView,
} from "./commandView";
import { createFence, identityMatches, type FenceContext } from "./fence";
import { addPending, clearPending, listPending } from "./pendingCommands";
import type { ExecutionCommandResponse } from "../../types";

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
  // The shown generation is old: the caller re-reads the execution state (never retargets).
  onStaleGeneration?: () => void;
}) {
  const { enabled, tenantID, sessionID, generation, reloadKey, onStaleGeneration } = opts;
  const active = enabled && Boolean(tenantID && sessionID && generation);
  const key = contextKey(tenantID, sessionID, generation ?? "");
  const [stored, setStored] = useState<OutcomesView>(() => initialView(key));
  const [commandViews, setCommandViews] = useState<{ key: string; views: CommandView[] }>({
    key,
    views: [],
  });
  const outcomesFence = useRef(createFence()).current;
  const commandFence = useRef(createFence()).current;
  const ctx: FenceContext = useMemo(
    () => ({ tenantID, sessionID, generation: generation ?? "" }),
    [tenantID, sessionID, generation],
  );
  const view = viewFor(stored, key);
  const commands = commandViews.key === key ? commandViews.views : [];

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
        if (classifyError(error) === "stale_generation") onStaleGeneration?.();
      });
  }, [active, ctx, key, outcomesFence, onStaleGeneration]);

  const upsert = useCallback(
    (next: CommandView) =>
      setCommandViews((prev) => {
        const base = prev.key === key ? prev.views : [];
        return {
          key,
          views: [...base.filter((v) => v.id !== next.id), next].slice(-5),
        };
      }),
    [key],
  );

  // Look one command up in the durable audit. Never sends or retries a command.
  const lookupCommand = useCallback(
    (id: string, command: string) => {
      if (!active) return;
      const token = commandFence.begin(ctx);
      api
        .getMerchantCommandOutcome(ctx.tenantID, ctx.sessionID, id, ctx.generation, token.signal)
        .then((record) => {
          if (!commandFence.isCurrent(token)) return;
          if (!identityMatches(record.identity, token.ctx) || record.command_id !== id)
            return upsert(unknownView(id, command));
          upsert(viewFromRecord(record, command));
        })
        .catch((error: unknown) => {
          if (!commandFence.isCurrent(token)) return;
          const kind = classifyError(error);
          upsert({
            ...unknownView(id, command),
            state: kind === "unavailable" ? "unavailable" : "unknown",
          });
        });
    },
    [active, commandFence, ctx, upsert],
  );

  const userID = api.userID;
  const pendingCtx = useMemo(
    () => ({ userID, tenantID, sessionID, generation: generation ?? "" }),
    [userID, tenantID, sessionID, generation],
  );
  const store = typeof window === "undefined" ? undefined : window.sessionStorage;

  // Context change: reset, drop other contexts' pending ids, re-read durable authority.
  useEffect(() => {
    if (!active) return;
    setStored(initialView(key));
    if (store) clearPending(store, pendingCtx);
    load();
    // Reload recovery: look every remembered id up in the durable audit. One at a time.
    const pending = store ? listPending(store, pendingCtx) : [];
    const last = pending[pending.length - 1];
    if (last) lookupCommand(last.command_id, last.command);
    return () => {
      outcomesFence.cancel();
      commandFence.cancel();
    };
  }, [active, key, reloadKey, load, lookupCommand, outcomesFence, commandFence, pendingCtx, store]);

  // Re-read on focus / becoming visible.
  useEffect(() => {
    if (!active || typeof document === "undefined") return;
    const onVisible = () => document.visibilityState !== "hidden" && load();
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, load]);

  return {
    view,
    commands,
    reload: load,
    commandSending(id: string, command: string) {
      if (store) addPending(store, pendingCtx, { command_id: id, command });
      upsert(sendingView(id, command));
    },
    commandResult(id: string, result: ExecutionCommandResponse) {
      upsert(viewFromResponse(id, result));
    },
    commandUnknown(id: string, command: string) {
      upsert(unknownView(id, command));
      lookupCommand(id, command);
    },
    lookupCommand,
  };
}
