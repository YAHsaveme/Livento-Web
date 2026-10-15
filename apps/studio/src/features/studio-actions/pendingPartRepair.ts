type RepairStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;
const prefix = "livento:pending-script-part:v1:";
const storageKey = (scope: readonly (string | number)[]) => prefix + JSON.stringify(scope);

// Store only opaque identity, never script text or credentials. Ambiguous
// requests stay pinned across reloads; only a terminal response releases them.
export function partRepairKey(
  scope: readonly (string | number)[],
  storage?: RepairStorage,
): string {
  try {
    const target = storage ?? window.sessionStorage;
    const name = storageKey(scope);
    const existing = target.getItem(name);
    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing;
    let pending = 0;
    for (let i = 0; i < target.length; i++) if (target.key(i)?.startsWith(prefix)) pending++;
    if (pending >= 100) throw new Error("pending limit");
    const key = crypto.randomUUID();
    target.setItem(name, key);
    if (target.getItem(name) !== key) throw new Error("storage unavailable");
    return key;
  } catch {
    throw new Error(
      "Không lưu được mã yêu cầu soạn phần này. Chưa gọi AI; hãy cho phép lưu trữ của trình duyệt rồi thử lại.",
    );
  }
}

export function finishPartRepair(
  scope: readonly (string | number)[],
  key: string,
  storage?: RepairStorage,
) {
  try {
    const target = storage ?? window.sessionStorage;
    const name = storageKey(scope);
    if (target.getItem(name) === key) target.removeItem(name);
  } catch {
    /* Retaining a terminal identity is safe: server replay returns the same job. */
  }
}
