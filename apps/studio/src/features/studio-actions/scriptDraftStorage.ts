const prefix = "livento.studio.script-draft.";
export type ScriptDraftOrigin = number | "recovered" | null;
const key = (scope: string, productID: string) =>
  `${prefix}${encodeURIComponent(scope)}.${encodeURIComponent(productID)}`;

export function readScriptDraft(
  scope: string,
  productID: string,
  savedText: string,
): string[] | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(key(scope, productID)) || "null");
    if (
      value?.savedText === savedText &&
      Array.isArray(value.parts) &&
      value.parts.every((part: unknown) => typeof part === "string")
    )
      return value.parts;
  } catch {
    /* Browser storage is optional. */
  }
  return null;
}

export function writeScriptDraft(
  scope: string,
  productID: string,
  savedText: string,
  parts: string[],
  segmentIndices?: ScriptDraftOrigin[],
) {
  try {
    window.sessionStorage.setItem(
      key(scope, productID),
      JSON.stringify({ savedText, parts, segmentIndices }),
    );
  } catch {
    /* Keep the in-memory draft. */
  }
}

// Old drafts have only paragraph text. Keep them, but never guess a paid AI target from position.
export function readScriptDraftOrigins(
  scope: string,
  productID: string,
  savedText: string,
): ScriptDraftOrigin[] | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(key(scope, productID)) || "null");
    if (
      value?.savedText === savedText &&
      Array.isArray(value.parts) &&
      Array.isArray(value.segmentIndices) &&
      value.segmentIndices.length === value.parts.length &&
      value.segmentIndices.every(
        (index: unknown) =>
          index === null ||
          index === "recovered" ||
          (typeof index === "number" && Number.isInteger(index) && index >= 0),
      )
    )
      return value.segmentIndices;
  } catch {
    /* Browser storage is optional. */
  }
  return null;
}

export function removeScriptDraft(scope: string, productID: string) {
  try {
    window.sessionStorage.removeItem(key(scope, productID));
  } catch {
    /* Browser storage is optional. */
  }
}

export function clearScriptDrafts() {
  try {
    const storage = window.sessionStorage;
    for (let index = storage.length - 1; index >= 0; index--) {
      const item = storage.key(index);
      if (item?.startsWith(prefix)) storage.removeItem(item);
    }
  } catch {
    /* Logout must still finish when storage is unavailable. */
  }
}
