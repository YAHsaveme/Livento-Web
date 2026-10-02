import { api } from "../../api";
import { withoutSessionMutations, type Catalog, type OperationInput } from "./contracts";

export async function loadRuntimeCatalog(): Promise<Catalog> {
  return withoutSessionMutations(
    await api.request<Catalog>("/operations/ai-runtime/capabilities", {}),
  );
}

export async function executeRuntimeOperation(
  input: OperationInput,
  signal: AbortSignal,
): Promise<Response> {
  // Refresh through the existing HttpOnly-cookie session flow. Provider keys
  // never reach the frontend, and mutations are never automatically replayed.
  if (!(await api.refreshSession()))
    throw new Error("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.");
  return fetch(`${api.baseURL}/operations/ai-runtime/execute`, {
    method: "POST",
    credentials: "include",
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${api.token}`,
      "X-Livento-Client": "web",
    },
    body: JSON.stringify(input),
  });
}

export async function readProgress(
  response: Response,
  signal: AbortSignal,
  update: (value: string) => void,
) {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let text = "";
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      text = (text + decoder.decode(value, { stream: true })).slice(-32_000);
      update(text);
    }
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}
