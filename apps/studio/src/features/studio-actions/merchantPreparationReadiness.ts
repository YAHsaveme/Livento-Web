import type { AIRuntimeScriptSetBindingResponse } from "../../api/transport";
import type { MerchantPreparation } from "../../types";

// Studio may continue only after the current approved set has an exact,
// successful binding receipt for the selected session. Approval alone is not
// evidence that runtime will speak those versions.
export function isMerchantPreparationReady(
  preparation: MerchantPreparation | null,
  binding: AIRuntimeScriptSetBindingResponse | null,
  sessionID: string,
): boolean {
  if (!preparation || !binding || !binding.ok || binding.session_id !== sessionID) return false;
  if (binding.binding.script_set_id !== preparation.id || preparation.product_ids.length === 0)
    return false;

  const boundByProduct = new Map(
    binding.binding.products.map((product) => [product.product_id, product]),
  );
  if (boundByProduct.size !== preparation.product_ids.length) return false;
  return preparation.product_ids.every((productID) => {
    const item = preparation.items[productID];
    const bound = boundByProduct.get(productID);
    return Boolean(
      item?.state === "APPROVED" &&
      item.approved_version_id &&
      bound?.approved_version_id === item.approved_version_id &&
      bound.spoken_text.trim(),
    );
  });
}

// The runtime names the receipt after its own session id (rt_...), while Studio works with the
// business session id. The API only returns a receipt after checking it belongs to this session,
// so the receipt is stored under the session it was requested for. Without this the receipt never
// matches and Studio never lets the owner continue.
export function receiptForSession(
  receipt: AIRuntimeScriptSetBindingResponse,
  sessionID: string,
): AIRuntimeScriptSetBindingResponse {
  return { ...receipt, session_id: sessionID };
}
