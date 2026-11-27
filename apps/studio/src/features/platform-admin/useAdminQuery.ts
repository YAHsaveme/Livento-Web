import { useEffect, useRef, useState } from "react";
import { adminFailureOf, type AdminFailure } from "./adminFailure.ts";

export type AdminQueryKind =
  "idle" | "loading" | "ready" | "forbidden" | "disabled" | "unavailable";
export type AdminQueryState<T> =
  | { key: string; kind: "idle" | "loading" | "forbidden" | "disabled" }
  // Why a read failed (see adminFailure): absent when the state was not produced by a failed read.
  | { key: string; kind: "unavailable"; failure?: AdminFailure }
  | { key: string; kind: "ready"; data: T };

type Loader<T> = (signal: AbortSignal) => Promise<T>;
type StateSink<T> = (state: AdminQueryState<T>) => void;

function failureKind(error: unknown): Exclude<AdminQueryKind, "idle" | "loading" | "ready"> {
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? Number((error as { status?: unknown }).status)
      : 0;
  if (status === 401 || status === 403) return "forbidden";
  if (status === 404) return "disabled";
  return "unavailable";
}

export function createAdminRequestCoordinator<T>(sink: StateSink<T>) {
  let generation = 0;
  let active: AbortController | null = null;
  return {
    run(key: string, load: Loader<T>) {
      generation += 1;
      const mine = generation;
      active?.abort();
      const controller = new AbortController();
      active = controller;
      sink({ key, kind: "loading" });
      void load(controller.signal)
        .then((data) => {
          if (!controller.signal.aborted && mine === generation) sink({ key, kind: "ready", data });
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted || mine !== generation) return;
          const kind = failureKind(error);
          sink(
            kind === "unavailable" ? { key, kind, failure: adminFailureOf(error) } : { key, kind },
          );
        });
      return () => {
        controller.abort();
        if (mine === generation) generation += 1;
      };
    },
    cancel(key = "") {
      generation += 1;
      active?.abort();
      active = null;
      sink({ key, kind: "idle" });
    },
  };
}

export function visibleAdminQueryState<T>(
  state: AdminQueryState<T>,
  identityKey: string,
  enabled: boolean,
  token: string,
): AdminQueryState<T> {
  if (!enabled || !token) return { key: identityKey, kind: "idle" };
  return state.key === identityKey ? state : { key: identityKey, kind: "loading" };
}

export function useAdminQuery<T>({
  token,
  key,
  enabled = true,
  load,
}: {
  token: string;
  key: string;
  enabled?: boolean;
  load: Loader<T>;
}): AdminQueryState<T> {
  const [state, setState] = useState<AdminQueryState<T>>({ key: "", kind: "idle" });
  const loadRef = useRef(load);
  loadRef.current = load;
  const coordinatorRef = useRef<ReturnType<typeof createAdminRequestCoordinator<T>> | null>(null);
  if (!coordinatorRef.current) coordinatorRef.current = createAdminRequestCoordinator<T>(setState);
  const identityKey = `${token}|${key}`;

  useEffect(() => {
    const coordinator = coordinatorRef.current!;
    if (!enabled || !token) {
      coordinator.cancel(identityKey);
      return;
    }
    return coordinator.run(identityKey, (signal) => loadRef.current(signal));
  }, [enabled, identityKey]);

  return visibleAdminQueryState(state, identityKey, enabled, token);
}
