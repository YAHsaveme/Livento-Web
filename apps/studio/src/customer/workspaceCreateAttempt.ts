import { workspaceSlug } from "./format.ts";

export interface WorkspaceCreateAttempt {
  name: string;
  slug: string;
  idempotencyKey: string;
}

// A retry after a lost response must replay the same slug and Idempotency-Key, otherwise the
// server creates a second business. A different name starts a new attempt.
export function workspaceCreateAttempt(
  previous: WorkspaceCreateAttempt | null,
  rawName: string,
): WorkspaceCreateAttempt {
  const name = rawName.trim();
  if (previous && previous.name === name) return previous;
  return {
    name,
    slug: workspaceSlug(name),
    idempotencyKey: `web-workspace-${crypto.randomUUID()}`,
  };
}
