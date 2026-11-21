// The API wraps successful JSON as { success, data, request_id }; accept the bare manifest too.
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function unwrapManifest<T = Record<string, unknown>>(payload: unknown): T {
  const inner = isObject(payload) && payload.success === true ? payload.data : payload;
  if (!isObject(inner)) throw new Error("manifest is not an object");
  return inner as T;
}
