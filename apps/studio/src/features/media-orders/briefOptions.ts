// Danh sách lựa chọn của form đặt ảnh/video. Mã (code) khớp API customer-service (domain/media_brief.go);
// nhãn tiếng Việt dùng cho form của khách và cho chi tiết đơn của đội. Thuần logic, không React.

export interface Option {
  code: string;
  label: string;
}
const o = (pairs: Array<[string, string]>): Option[] =>
  pairs.map(([code, label]) => ({ code, label }));

export const CATEGORIES: string[] = [
  "Thời trang",
  "Mỹ phẩm, làm đẹp",
  "Đồ gia dụng, nhà bếp",
  "Điện tử, phụ kiện",
  "Thực phẩm, đồ uống",
  "Mẹ và bé",
  "Nội thất, trang trí",
  "Thể thao, sức khỏe",
  "Khác",
];

export const PURPOSES: Option[] = o([
  ["shopee", "Shopee"],
  ["tiktok", "TikTok Shop"],
  ["facebook", "Facebook"],
  ["web", "Website"],
  ["ads", "Quảng cáo"],
  ["other", "Khác"],
]);
export const IMAGE_ROLES: Option[] = o([
  ["cover", "Ảnh bìa, ảnh chính"],
  ["detail", "Ảnh chi tiết, tính năng"],
  ["lifestyle", "Ảnh đang dùng, đời thường"],
  ["banner", "Banner quảng cáo"],
  ["mixed", "Bộ nhiều loại (đội ngũ đề xuất)"],
]);
export const INPUT_ANGLES: Option[] = o([
  ["front", "Mặt trước"],
  ["back", "Mặt sau"],
  ["side", "Mặt bên"],
  ["top", "Từ trên xuống"],
  ["detail", "Cận chi tiết"],
  ["in_use", "Đang sử dụng"],
  ["packaging", "Bao bì, hộp"],
]);
export const BACKGROUNDS: Option[] = o([
  ["white", "Nền trắng sạch"],
  ["solid_color", "Nền một màu"],
  ["indoor", "Trong nhà (phòng khách, bếp, phòng ngủ)"],
  ["outdoor", "Ngoài trời, thiên nhiên"],
  ["luxury", "Sang trọng (đá, kính, ánh kim)"],
  ["ai_choose", "Để đội ngũ chọn"],
]);
export const LIGHTINGS: Option[] = o([
  ["soft_natural", "Ánh sáng tự nhiên, mềm"],
  ["bright_studio", "Sáng rõ kiểu studio"],
  ["warm", "Ấm, dịu"],
  ["dramatic", "Tương phản mạnh, nổi bật"],
  ["ai_choose", "Để đội ngũ chọn"],
]);
export const TONES: Option[] = o([
  ["bright_fresh", "Tươi sáng"],
  ["warm", "Ấm"],
  ["cool", "Mát, lạnh"],
  ["pastel", "Pastel nhẹ nhàng"],
  ["dark_luxury", "Tối, sang trọng"],
  ["ai_choose", "Để đội ngũ chọn"],
]);
export const MODEL_TYPES: Option[] = o([
  ["none", "Không có người"],
  ["hands_only", "Chỉ có bàn tay"],
  ["female", "Người mẫu nữ"],
  ["male", "Người mẫu nam"],
  ["ai_choose", "Để đội ngũ chọn"],
]);
export const OVERLAY_POSITIONS: Option[] = o([
  ["top", "Phía trên"],
  ["center", "Ở giữa"],
  ["bottom", "Phía dưới"],
  ["ai_choose", "Để đội ngũ chọn"],
]);
export const LOGO_MODES: Option[] = o([
  ["none", "Không dùng logo"],
  ["keep_on_product", "Chỉ giữ logo có sẵn trên sản phẩm"],
  ["add_logo", "Chèn logo của tôi (tải kèm cùng ảnh sản phẩm)"],
]);
export const AVOID_OPTIONS: Option[] = o([
  ["wrong_color", "Đổi màu sản phẩm"],
  ["cut_logo", "Cắt hoặc che logo"],
  ["add_text", "Tự thêm chữ"],
  ["heavy_effects", "Hiệu ứng quá đà"],
  ["change_shape", "Đổi hình dạng sản phẩm"],
  ["add_props", "Thêm đồ vật không liên quan"],
  ["retouch_skin", "Chỉnh da người mẫu quá mức"],
]);
export const DURATIONS: Option[] = o([
  ["10", "10 giây"],
  ["15", "15 giây"],
  ["20", "20 giây"],
  ["30", "30 giây"],
  ["45", "45 giây"],
  ["60", "60 giây"],
]);
export const PACES: Option[] = o([
  ["slow", "Chậm, êm"],
  ["medium", "Vừa"],
  ["fast", "Nhanh, dồn dập"],
]);
export const MUSICS: Option[] = o([
  ["none", "Không nhạc"],
  ["upbeat", "Sôi động"],
  ["calm", "Nhẹ nhàng"],
  ["trendy", "Thịnh hành, bắt trend"],
  ["luxury", "Sang trọng"],
  ["ai_choose", "Để đội ngũ chọn"],
]);
export const VOICES: Option[] = o([
  ["none", "Không giọng đọc"],
  ["female", "Giọng nữ"],
  ["male", "Giọng nam"],
  ["ai_choose", "Để đội ngũ chọn"],
]);
export const SUBTITLES: Option[] = o([
  ["on", "Có phụ đề"],
  ["off", "Không phụ đề"],
]);

// Nhãn tên trường + bảng mã -> nhãn, dùng cho chi tiết đơn của đội. Thứ tự mảng là thứ tự hiển thị.
const FIELDS: Array<{ key: string; label: string; options?: Option[] }> = [
  { key: "product_name", label: "Tên sản phẩm" },
  { key: "product_type", label: "Ngành hàng, loại sản phẩm" },
  { key: "selling_points", label: "Điểm bán chính" },
  { key: "colors_materials", label: "Màu sắc, chất liệu thật" },
  { key: "purpose", label: "Dùng đăng ở đâu", options: PURPOSES },
  { key: "image_role", label: "Loại ảnh cần", options: IMAGE_ROLES },
  { key: "input_angles", label: "Góc ảnh khách đã tải", options: INPUT_ANGLES },
  { key: "aspect_ratio", label: "Tỉ lệ khung" },
  { key: "duration_seconds", label: "Độ dài video (giây)" },
  { key: "pace", label: "Nhịp video", options: PACES },
  { key: "opening_scene", label: "Cảnh mở đầu" },
  { key: "key_message", label: "Thông điệp chính" },
  { key: "voiceover_or_text", label: "Lời thoại hoặc chữ chèn" },
  { key: "voice", label: "Giọng đọc", options: VOICES },
  { key: "subtitles", label: "Phụ đề", options: SUBTITLES },
  { key: "music", label: "Nhạc nền", options: MUSICS },
  { key: "cta", label: "Lời kêu gọi hành động" },
  { key: "background", label: "Nền, bối cảnh", options: BACKGROUNDS },
  { key: "lighting", label: "Ánh sáng", options: LIGHTINGS },
  { key: "tone", label: "Tông màu", options: TONES },
  { key: "model_type", label: "Người mẫu", options: MODEL_TYPES },
  { key: "style_notes", label: "Phong cách mong muốn" },
  { key: "reference_urls", label: "Đường dẫn tham khảo" },
  { key: "overlay_text", label: "Chữ chèn trên hình (đúng từng chữ)" },
  { key: "overlay_position", label: "Vị trí chữ chèn", options: OVERLAY_POSITIONS },
  { key: "logo_mode", label: "Logo", options: LOGO_MODES },
  { key: "must_keep_notes", label: "Chữ, logo, chi tiết phải giữ nguyên" },
  { key: "avoid_options", label: "Không được làm", options: AVOID_OPTIONS },
  { key: "must_avoid_notes", label: "Điều không được làm (ghi thêm)" },
];

const text = (v: unknown): string =>
  Array.isArray(v) ? v.map(text).filter(Boolean).join(", ") : v == null ? "" : String(v);

// Dòng hiển thị của form một đơn cho đội: theo thứ tự cố định, mã lạ (API mới hơn Web) hiện nguyên mã.
export function formEntries(form: Record<string, unknown>): Array<[string, string]> {
  const known = new Set(FIELDS.map((f) => f.key));
  const rows: Array<[string, string]> = [];
  for (const f of FIELDS) {
    if (!(f.key in form)) continue;
    const label = (code: string) => f.options?.find((x) => x.code === code)?.label ?? code;
    const v = form[f.key];
    rows.push([
      f.label,
      Array.isArray(v) ? v.map((c) => label(text(c))).join(", ") : label(text(v)),
    ]);
  }
  for (const [k, v] of Object.entries(form)) if (!known.has(k)) rows.push([k, text(v)]);
  return rows;
}
