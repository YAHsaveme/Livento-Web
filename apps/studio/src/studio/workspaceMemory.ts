import type { StreamSession, Workspace } from "../types.ts";

// The workspace the person used last, per user, so a new tab or device opens the same one instead of
// the first in the list. A stale or foreign id is ignored: it must still be one of the user's workspaces.
const keyFor = (userID: string) => `livento.studio.last-workspace.${userID}`;

type Store = Pick<Storage, "getItem" | "setItem">;

export function readLastWorkspace(store: Store | undefined, userID: string): string {
  if (!store || !userID) return "";
  try {
    return store.getItem(keyFor(userID)) || "";
  } catch {
    return "";
  }
}

export function rememberLastWorkspace(store: Store | undefined, userID: string, id: string) {
  if (!store || !userID || !id) return;
  try {
    store.setItem(keyFor(userID), id);
  } catch {
    // storage blocked: the next tab falls back to the first workspace
  }
}

/** Order: the link's ?workspace=, the tab's own choice, the last one used by this user, the first. */
export function pickWorkspaceID(
  workspaces: Workspace[],
  choice: { entry?: string; tab?: string | null; last?: string },
): string {
  const has = (id?: string | null) => (id ? workspaces.find((item) => item.id === id)?.id : "");
  return has(choice.entry) || has(choice.tab) || has(choice.last) || workspaces[0]?.id || "";
}

export type LiveElsewhere = { workspaceID: string; name: string; sessionID: string };

/** Other workspaces that currently have a live session (first live session of each). */
export function liveElsewhere(
  found: { workspace: Workspace; streams: StreamSession[] }[],
  activeID: string,
): LiveElsewhere[] {
  const out: LiveElsewhere[] = [];
  for (const { workspace, streams } of found) {
    if (workspace.id === activeID) continue;
    const live = streams.find((stream) => ["live", "paused", "ending"].includes(stream.status));
    if (live) out.push({ workspaceID: workspace.id, name: workspace.name, sessionID: live.id });
  }
  return out;
}

/**
 * Reads the other workspaces one at a time (never a burst) and stops at the first 429.
 * Returns what could be read plus the first failure, so the caller can back off.
 */
export async function readOtherWorkspaces(
  others: Workspace[],
  read: (id: string) => Promise<StreamSession[]>,
  isCurrent: () => boolean = () => true,
): Promise<{ found: { workspace: Workspace; streams: StreamSession[] }[]; failure?: unknown }> {
  const found: { workspace: Workspace; streams: StreamSession[] }[] = [];
  let failure: unknown;
  for (const workspace of others) {
    if (!isCurrent()) break;
    try {
      found.push({ workspace, streams: await read(workspace.id) });
    } catch (error) {
      failure ??= error;
      if ((error as { status?: number } | null)?.status === 429) break;
    }
  }
  return { found, failure };
}
