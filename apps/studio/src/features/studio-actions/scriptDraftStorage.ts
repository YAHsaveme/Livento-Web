const prefix = "livento.studio.script-draft.";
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
) {
  try {
    window.sessionStorage.setItem(key(scope, productID), JSON.stringify({ savedText, parts }));
  } catch {
    /* Keep the in-memory draft. */
  }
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
