export type Schema = {
  $ref?: string;
  type?: string;
  title?: string;
  description?: string;
  enum?: Array<string | number>;
  properties?: Record<string, Schema>;
  required?: string[];
  anyOf?: Schema[];
  default?: unknown;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
};

export type Operation = {
  id: string;
  method: string;
  path: string;
  summary: string;
  description: string;
  parameters: Array<{ name: string; in: string; required: boolean; schema: Schema }> | null;
  body?: Schema;
  body_required: boolean;
};

export type Catalog = { operations: Operation[]; schemas: Record<string, Schema> };

// P0-FB-015 (C1): session-scoped mutations and the LiveKit room grant leave the
// generic operator catalog; the tenant-scoped Studio actions are the only path.
// The API drops them too; this keeps an older catalog from offering them.
export function isSessionMutation(operation: Pick<Operation, "method" | "path">): boolean {
  if (operation.path.includes("/media/livekit/room/")) return true;
  return (
    operation.method.toUpperCase() !== "GET" && /\/sessions\/\{[^}/]+\}(\/|$)/.test(operation.path)
  );
}

export function withoutSessionMutations(catalog: Catalog): Catalog {
  return { ...catalog, operations: catalog.operations.filter((item) => !isSessionMutation(item)) };
}
export type OperationInput = {
  operation_id: string;
  parameters: Record<string, string>;
  query: Record<string, string>;
  body?: Record<string, unknown>;
  idempotency_key: string;
};

export function resolveSchema(
  schema: Schema | undefined,
  catalog: Catalog,
  seen = new Set<string>(),
): Schema {
  if (!schema) return {};
  if (schema.$ref) {
    if (seen.has(schema.$ref)) return {};
    seen.add(schema.$ref);
    return resolveSchema(catalog.schemas[schema.$ref.split("/").at(-1) || ""], catalog, seen);
  }
  if (schema.anyOf)
    return {
      ...schema,
      ...resolveSchema(
        schema.anyOf.find((item) => item.type !== "null"),
        catalog,
        seen,
      ),
    };
  return schema;
}

export function operationGroup(operation: Operation): string {
  if (operation.path.includes("/entities")) return "Dữ liệu sản phẩm";
  if (operation.path.includes("/script-sets")) return "Kịch bản";
  if (operation.path.includes("/avatars")) return "Nhân vật AI";
  if (operation.path.includes("/sessions")) return "Phiên hoạt động";
  if (operation.path.includes("/media")) return "Xem và nghe";
  return "Cấu hình AI";
}

const actions: Record<string, string> = {
  "render-preview": "Xem trước dữ liệu",
  suggestions: "Gợi ý từ nội dung",
  "approve-batch": "Duyệt nhiều kịch bản",
  "generate-batch": "Tạo nhiều kịch bản",
  cancel: "Dừng tạo kịch bản",
  events: "Theo dõi tiến độ",
  approve: "Duyệt phiên bản",
  draft: "Lưu bản nháp",
  fix: "Sửa theo kết quả kiểm tra",
  generate: "Tạo kịch bản",
  "generation-preview": "Xem kế hoạch tạo",
  regenerate: "Tạo lại",
  submit: "Kiểm tra bản nháp",
  "script-set": "Gắn bộ kịch bản",
  preset: "Áp dụng giọng có sẵn",
  preview: "Nghe thử giọng",
  health: "Kiểm tra sức khỏe",
  llm: "Chọn mô hình ngôn ngữ",
  tts: "Chọn giọng đọc",
};

export function operationLabel(operation: Operation): string {
  const tail = operation.path.split("/").at(-1) || "";
  if (operation.path.endsWith("/config"))
    return operation.method === "GET" ? "Xem cấu hình" : "Cập nhật cấu hình phiên";
  if (actions[tail]) return actions[tail];
  if (operation.method === "GET") return tail.startsWith("{") ? "Xem chi tiết" : "Xem danh sách";
  return (
    (
      { POST: "Tạo mới", PUT: "Lưu thay đổi", PATCH: "Cập nhật", DELETE: "Xóa" } as Record<
        string,
        string
      >
    )[operation.method] || operation.summary
  );
}

export function defaultOperation(operations: Operation[]): string {
  return (
    (
      operations.find(
        (item) =>
          item.method === "GET" && !item.parameters?.some((parameter) => parameter.required),
      ) ||
      operations.find((item) => item.method === "GET") ||
      operations[0]
    )?.id || ""
  );
}

export const fieldLabels: Record<string, string> = {
  tts_id: "Mã bộ đọc",
  voice_id: "Mã giọng",
  engine: "Bộ xử lý",
  model: "Mô hình",
  model_path: "Đường dẫn mô hình trên máy AI",
  device: "Thiết bị xử lý",
  extra: "Cấu hình bổ sung",
  sample_rate: "Tần số âm thanh",
  ref_audio: "Âm thanh tham chiếu",
  name: "Tên",
  title: "Tiêu đề",
  text: "Nội dung",
  actor: "Người duyệt",
  entity_id: "Mã dữ liệu",
  entity_type: "Loại dữ liệu",
  set_id: "Mã bộ kịch bản",
  product_id: "Mã sản phẩm",
  product_ids: "Các mã sản phẩm",
  avatar_id: "Mã nhân vật",
  session_id: "Mã phiên",
  batch_id: "Mã đợt tạo",
  segment_index: "Vị trí đoạn",
  revision: "Phiên bản chỉnh sửa",
  version_id: "Phiên bản cần duyệt",
  version_ids: "Phiên bản theo sản phẩm",
  display_text: "Nội dung hiển thị",
  spoken_text: "Nội dung đọc",
  target_duration_s: "Thời lượng (giây)",
  brief: "Thông tin buổi live",
  note: "Ghi chú",
  transition_policy: "Cách chuyển sản phẩm",
  id: "Mã dữ liệu",
  common: "Thông tin chính",
  fact_rows: "Thông tin bổ sung",
  knowledge_blocks: "Nội dung tham khảo",
  aliases: "Tên gọi khác",
  tags: "Nhãn",
  selectors: "Thông tin cần xem",
  max_block_chars: "Giới hạn ký tự",
  scope: "Phạm vi",
  ref_photo_url: "Địa chỉ ảnh nhân vật",
  voice: "Giọng đọc",
  is_sandbox: "Phiên thử nghiệm",
};
