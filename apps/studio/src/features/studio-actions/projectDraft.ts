import { readScriptDraft, removeScriptDraft, writeScriptDraft } from "./scriptDraftStorage.ts";

import type { StreamSession } from "../../types.ts";

export type ProjectDraft = { title: string; script: string; canvasFormat: string };
// The account is part of the scope: a session that expired under user A must never hand A's
// unsaved text to user B on the same tab/workspace/session. No user (signed out) = no draft.
const scope = (userID: string, tenantID: string, sessionID: string) =>
  JSON.stringify([userID, tenantID, sessionID, "project"]);

export function restoreProjectDraft(
  userID: string,
  tenantID: string,
  sessionID: string,
  saved: ProjectDraft,
) {
  if (!userID) return saved;
  const parts = readScriptDraft(
    scope(userID, tenantID, sessionID),
    "project",
    JSON.stringify(saved),
  );
  return parts?.length === 3 && ["portrait", "landscape", "square"].includes(parts[2])
    ? { title: parts[0], script: parts[1], canvasFormat: parts[2] }
    : saved;
}

export function persistProjectDraft(
  userID: string,
  tenantID: string,
  sessionID: string,
  saved: ProjectDraft,
  draft: ProjectDraft,
) {
  if (!userID) return;
  if (JSON.stringify(saved) === JSON.stringify(draft)) {
    removeScriptDraft(scope(userID, tenantID, sessionID), "project");
  } else {
    writeScriptDraft(scope(userID, tenantID, sessionID), "project", JSON.stringify(saved), [
      draft.title,
      draft.script,
      draft.canvasFormat,
    ]);
  }
}

export const PROJECT_DRAFT_LEAVE_NOTICE =
  "Bạn chưa lưu tên phiên hoặc gợi ý kịch bản. Bản nháp được giữ trong trình duyệt này để bạn quay lại. Bạn vẫn muốn rời bước Nội dung?";

/** Only the fields the merchant actually edited are sent, so an untouched field never overwrites a newer server value. */
export function changedProjectFields(saved: ProjectDraft, draft: ProjectDraft) {
  const changed: Partial<ProjectDraft> = {};
  if (draft.title !== saved.title) changed.title = draft.title;
  if (draft.script !== saved.script) changed.script = draft.script;
  if (draft.canvasFormat !== saved.canvasFormat) changed.canvasFormat = draft.canvasFormat;
  return changed;
}

/** True when someone else already changed a field the merchant is about to overwrite. */
export function serverChangedEditedField(
  saved: ProjectDraft,
  changed: Partial<ProjectDraft>,
  server: ProjectDraft,
) {
  return (Object.keys(changed) as (keyof ProjectDraft)[]).some((key) => server[key] !== saved[key]);
}

export const PROJECT_CONFLICT_NOTICE =
  "Người khác vừa thay đổi chính phần bạn đang sửa trong phiên này. Lưu bây giờ sẽ ghi đè thay đổi đó. Bạn vẫn muốn lưu?";

export const PROJECT_UNVERIFIED_NOTICE =
  "Không kiểm tra được thay đổi mới từ máy chủ. Bản nháp của bạn vẫn được giữ. Chọn OK để lưu và ghi đè mà không đối chiếu, hoặc Hủy để thử lại sau.";

export const PRE_SAVE_READ_TIMEOUT_MS = 8_000;

/** Latest copy of the session, or null when it cannot be read within the timeout. */
export async function readLatestStream(
  tenantID: string,
  sessionID: string,
  read: (tenantID: string, sessionID: string, signal: AbortSignal) => Promise<StreamSession>,
  timeoutMs = PRE_SAVE_READ_TIMEOUT_MS,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await Promise.race([
      read(tenantID, sessionID, controller.signal),
      new Promise<null>((resolve) =>
        controller.signal.addEventListener("abort", () => resolve(null)),
      ),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
