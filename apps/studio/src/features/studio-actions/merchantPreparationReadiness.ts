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
