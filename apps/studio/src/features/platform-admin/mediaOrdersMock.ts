import type { MediaOrdersApi } from "./mediaOrdersApi.ts";
import { parseTeamOrder, type MediaNote, type TeamOrder } from "./mediaOrderContracts.ts";

// Preview and test double: a tiny in-memory queue with the same transitions the server allows.
const at = "2026-11-09T02:00:00Z";
const seed = (n: number, status: TeamOrder["status"], type: "photo" | "video"): TeamOrder =>
  parseTeamOrder({
    id: `7a000000-0000-4000-8000-00000000000${n}`,
    code: `AB12CD3${n}`,
    order_type: type,
    quantity: n + 2,
    units_charged: n + 2,
    unit_kind: type,
    status,
    tenant_id: "7b000000-0000-4000-8000-000000000001",
    form:
      type === "photo"
        ? {
            product_name: "Kem dưỡng da",
            product_type: "Mỹ phẩm, làm đẹp",
            purpose: "shopee",
            aspect_ratio: "1:1",
            ...(n === 1
              ? {
                  form_version: 2,
                  rights_confirmed: true,
                  placement: "listing",
                  style_preset: "white_clean",
                  overlay_text: "Giảm 20%",
                  min_input_side_px: 900,
                  risk_flags: ["overlay_text", "low_res_input"],
                }
              : {}),
          }
        : { product_name: "Máy xay mini", key_message: "Xay nhanh, dễ rửa", aspect_ratio: "9:16" },
    created_at: at,
    files: [
      {
        id: `7c000000-0000-4000-8000-00000000000${n}`,
        role: "input",
        file_name: "san-pham.jpg",
        content_type: "image/jpeg",
        size_bytes: 120000,
        status: "ready",
      },
    ],
    history: [{ type: "created", created_at: at, actor_kind: "customer" }],
  });

export function createMockMediaOrdersApi(): MediaOrdersApi {
  let orders = [seed(1, "new", "photo"), seed(2, "in_progress", "video"), seed(3, "new", "photo")];
  const change = (id: string, patch: Partial<TeamOrder>) => {
    const found = orders.find((o) => o.id === id);
    if (!found) throw Error("NOT_FOUND");
    const next = { ...found, ...patch };
    orders = orders.map((o) => (o.id === id ? next : o));
    return next;
  };
  const notes: Record<string, MediaNote[]> = {};
  return {
    list: async (q) => ({
      orders: orders.filter(
        (o) =>
          (!q.status || q.status.split(",").includes(o.status)) &&
          (!q.order_type || o.order_type === q.order_type),
      ),
      limit: q.limit,
      offset: q.offset,
      has_more: false,
    }),
    get: async (id) => orders.find((o) => o.id === id) ?? Promise.reject(Error("NOT_FOUND")),
    downloadUrl: async () => "https://example.invalid/preview-file",
    claim: async (id) => change(id, { status: "in_progress", assignee: "me" }),
    needsInfo: async (id, message) => change(id, { status: "needs_info", info_request: message }),
    uploadResults: async (order, files, progress) => {
      files.forEach((_, i) => progress(i + 1));
      return order;
    },
    deliver: async (id, note) => change(id, { status: "delivered", delivery_note: note || null }),
    decideFix: async (id, decision) =>
      change(id, { status: decision === "accept" ? "redo_in_progress" : "delivered" }),
    refund: async (id, reason) =>
      change(id, { status: "refunded", refund_reason: reason, refund_state: "done" }),
    listNotes: async (id) => notes[id] ?? [],
    addNote: async (id, text) => {
      const note = {
        id: (notes[id]?.length ?? 0) + 1,
        author: "preview-operator",
        text,
        created_at: at,
      };
      notes[id] = [...(notes[id] ?? []), note];
      return note;
    },
  };
}
