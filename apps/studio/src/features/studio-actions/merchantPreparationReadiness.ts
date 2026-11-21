import type { AIRuntimeScriptSetBindingResponse } from "../../api/transport";
import type { AIRuntimeSession, MerchantPreparation } from "../../types";

// Script-first: the owner may leave the script step once every product of the set is approved. There is
// no avatar yet, so no receipt exists; the server binds the approved script when the avatar connects.
export function isMerchantScriptApproved(preparation: MerchantPreparation | null): boolean {
  if (!preparation || preparation.product_ids.length === 0) return false;
  return preparation.product_ids.every(
    (productID) => preparation.items[productID]?.state === "APPROVED",
  );
}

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

// Restore only the API's durable binding for this exact Runtime generation.
// Reading preparation must never perform a new bind or start providers.
export function restoredPreparationBinding(
  runtime: AIRuntimeSession | null,
  preparation: MerchantPreparation | null,
  sessionID: string,
): AIRuntimeScriptSetBindingResponse | null {
  const raw = runtime?.metadata?.merchant_binding;
  if (
    !runtime ||
    runtime.status !== "active" ||
    runtime.stream_session_id !== sessionID ||
    !preparation ||
    !raw ||
    typeof raw !== "object" ||
    Array.isArray(raw)
  )
    return null;
  const saved = raw as Record<string, unknown>;
  if (
    !runtime.metadata?.execution_generation ||
    saved.generation !== runtime.metadata.execution_generation ||
    !runtime.ai_session_id ||
    saved.runtime_session_id !== runtime.ai_session_id ||
    saved.script_set_id !== preparation.id ||
    !saved.approved_versions ||
    typeof saved.approved_versions !== "object" ||
    Array.isArray(saved.approved_versions)
  )
    return null;
  const versions = saved.approved_versions as Record<string, unknown>;
  if (Object.keys(versions).length !== preparation.product_ids.length) return null;
  const receipt: AIRuntimeScriptSetBindingResponse = {
    ok: true,
    session_id: sessionID,
    binding: {
      script_set_id: preparation.id,
      products: preparation.product_ids.map((id) => ({
        product_id: id,
        approved_version_id: typeof versions[id] === "string" ? versions[id] : "",
        spoken_text: preparation.items[id]?.current_version?.spoken_text || "",
      })),
    },
  };
  return isMerchantPreparationReady(preparation, receipt, sessionID) ? receipt : null;
}
