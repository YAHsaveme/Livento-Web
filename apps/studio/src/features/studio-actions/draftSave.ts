import type { LiventoApi } from "../../api";
import type { MerchantDraftInput, MerchantPreparation } from "../../types";

// Structured save (parts with ids) when the flag is on and every draft has parts; otherwise the
// whole-text save older servers know. Structured saves go one product at a time, and each one that
// lands is handed to onSaved at once: if a later product fails, the screen already holds the new
// version of the earlier ones, so saving again never sends their old version id.
export async function saveScriptDrafts(
  api: Pick<LiventoApi, "saveMerchantPreparationDrafts" | "saveMerchantPreparationParts">,
  tenantID: string,
  sessionID: string,
  drafts: MerchantDraftInput[],
  structured: boolean,
  newKey: () => string = () => crypto.randomUUID(),
  onSaved?: (preparation: MerchantPreparation) => void,
): Promise<MerchantPreparation> {
  if (!structured || drafts.some((draft) => !draft.expected_version_id || !draft.parts?.length))
    return api.saveMerchantPreparationDrafts(tenantID, sessionID, drafts);
  let latest: MerchantPreparation | undefined;
  const saved: string[] = [];
  for (const draft of drafts) {
    const name = draft.product_name || "Sản phẩm";
    try {
      latest = await api.saveMerchantPreparationParts(tenantID, sessionID, draft.product_id, {
        expected_version_id: draft.expected_version_id!,
        parts: draft.parts!,
        idempotency_key: newKey(),
      });
    } catch (error) {
      if (!saved.length) throw error;
      throw new Error(`Đã lưu ${saved.join(", ")}; ${name} chưa lưu được.`, { cause: error });
    }
    saved.push(name);
    onSaved?.(latest);
  }
  return latest as MerchantPreparation;
}
