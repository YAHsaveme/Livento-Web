import { readScriptDraft, removeScriptDraft, writeScriptDraft } from "./scriptDraftStorage.ts";

export type ProjectDraft = { title: string; script: string; canvasFormat: string };
const scope = (tenantID: string, sessionID: string) =>
  JSON.stringify([tenantID, sessionID, "project"]);

export function restoreProjectDraft(tenantID: string, sessionID: string, saved: ProjectDraft) {
  const parts = readScriptDraft(scope(tenantID, sessionID), "project", JSON.stringify(saved));
  return parts?.length === 3 && ["portrait", "landscape", "square"].includes(parts[2])
    ? { title: parts[0], script: parts[1], canvasFormat: parts[2] }
    : saved;
}

export function persistProjectDraft(
  tenantID: string,
  sessionID: string,
  saved: ProjectDraft,
  draft: ProjectDraft,
) {
  if (JSON.stringify(saved) === JSON.stringify(draft)) {
    removeScriptDraft(scope(tenantID, sessionID), "project");
  } else {
    writeScriptDraft(scope(tenantID, sessionID), "project", JSON.stringify(saved), [
      draft.title,
      draft.script,
      draft.canvasFormat,
    ]);
  }
}

export const PROJECT_DRAFT_LEAVE_NOTICE =
  "Bạn chưa lưu tên phiên hoặc gợi ý kịch bản. Bản nháp được giữ trong trình duyệt này để bạn quay lại. Bạn vẫn muốn rời bước Nội dung?";
