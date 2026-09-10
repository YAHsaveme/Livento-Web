export type StudioEntryIntent = "new" | "duplicate";

export interface StudioEntryContext {
  intent: StudioEntryIntent | null;
  projectID: string;
  workspaceID: string;
}

function safeEntryID(value: string | null) {
  const normalized = value?.trim() ?? "";
  return normalized.length <= 128 && /^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(normalized)
    ? normalized
    : "";
}

export function readStudioEntryIntent(search: string | URLSearchParams): StudioEntryContext {
  const params =
    typeof search === "string"
      ? new URLSearchParams(search.startsWith("?") ? search.slice(1) : search)
      : search;
  const rawIntent = params.get("intent");

  return {
    intent: rawIntent === "new" || rawIntent === "duplicate" ? rawIntent : null,
    projectID: safeEntryID(params.get("project")),
    workspaceID: safeEntryID(params.get("workspace")),
  };
}
