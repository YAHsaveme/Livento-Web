import type { LiventoApi } from "../../api";
import type { MerchantDraftInput, MerchantPreparation } from "../../types";

// Structured save (parts with ids) when the flag is on and every draft has parts; otherwise the
// whole-text save older servers know. Structured saves go one product at a time.
export async function saveScriptDrafts(
  api: Pick<LiventoApi, "saveMerchantPreparationDrafts" | "saveMerchantPreparationParts">,
  tenantID: string,
  sessionID: string,
  drafts: MerchantDraftInput[],
  structured: boolean,
  newKey: () => string = () => crypto.randomUUID(),
): Promise<MerchantPreparation> {
  if (!structured || drafts.some((draft) => !draft.expected_version_id || !draft.parts?.length))
    return api.saveMerchantPreparationDrafts(tenantID, sessionID, drafts);
  let latest: MerchantPreparation | undefined;
  for (const draft of drafts)
    latest = await api.saveMerchantPreparationParts(tenantID, sessionID, draft.product_id, {
      expected_version_id: draft.expected_version_id!,
      parts: draft.parts!,
      idempotency_key: newKey(),
    });
  return latest as MerchantPreparation;
}
