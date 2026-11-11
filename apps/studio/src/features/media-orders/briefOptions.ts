// Danh sách lựa chọn của form đặt ảnh/video. Mã (code) khớp API customer-service (domain/media_brief.go);
// nhãn tiếng Việt dùng cho form của khách và cho chi tiết đơn của đội. Thuần logic, không React.

export interface Option {
  code: string;
  label: string;
}
// Mã lạ (API mới hơn Web) hiện mềm: bỏ gạch dưới/gạch nối, hoa đầu câu, không lộ snake_case.
export function humanizeCode(code: string): string {
  const t = code.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
}
export const optionLabel = (list: Option[], code: string): string =>
  list.find((x) => x.code === code)?.label ?? humanizeCode(code);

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
  ["facebook", "Facebook/Instagram"],
  ["web", "Website"],
  ["ads", "Quảng cáo"],
  ["other", "Khác"],
]);
export const IMAGE_ROLES: Option[] = o([
  ["cover", "Ảnh bìa, ảnh chính"],
  ["detail", "Ảnh chi tiết, tính năng"],
  ["lifestyle", "Ảnh đang dùng, đời thường"],
  ["banner", "Banner quảng cáo"],
  ["mixed", "Bộ nhiều loại"],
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
  ["keep_on_product", "Giữ logo sẵn trên sản phẩm"],
  ["add_logo", "Chèn logo shop"],
]);
export const AVOID_OPTIONS: Option[] = o([
  ["wrong_color", "Sai màu"],
  ["cut_logo", "Cắt hoặc che logo"],
  ["add_text", "Thêm chữ"],
  ["heavy_effects", "Hiệu ứng nặng, lòe loẹt"],
  ["change_shape", "Đổi hình dáng"],
  ["add_props", "Thêm đạo cụ, vật lạ"],
  ["retouch_skin", "Chỉnh da, làm mịn người mẫu"],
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
  ["female_north", "Nữ giọng Bắc"],
  ["female_south", "Nữ giọng Nam"],
  ["male_north", "Nam giọng Bắc"],
  ["male_south", "Nam giọng Nam"],
  ["team_choice", "Để đội ngũ chọn"],
]);
export const SUBTITLES: Option[] = o([
  ["on", "Có phụ đề"],
  ["off", "Không phụ đề"],
]);

// ---- Form v2 (hợp đồng MEDIA_FORM_V2, mục D3) ----
export const IMAGE_ROLES_UI: Option[] = IMAGE_ROLES.filter((r) => r.code !== "banner");
export const AVOID_OPTIONS_UI: Option[] = AVOID_OPTIONS.filter((a) =>
  ["heavy_effects", "add_props", "retouch_skin"].includes(a.code),
);
export const VOICES_UI: Option[] = o([
  ["female_north", "Nữ giọng Bắc"],
  ["female_south", "Nữ giọng Nam"],
  ["male_north", "Nam giọng Bắc"],
  ["male_south", "Nam giọng Nam"],
  ["team_choice", "Để đội ngũ chọn"],
]);
export const MUSICS_UI: Option[] = MUSICS.filter((m) => m.code !== "none");
export const PRESENTATION_TYPES: Option[] = o([
  ["product_only", "Chỉ sản phẩm"],
  ["hands", "Có bàn tay cầm/dùng"],
  ["model_female", "Người mẫu nữ"],
  ["model_male", "Người mẫu nam"],
  ["team_choice", "Để đội ngũ chọn"],
  ["mannequin", "Mannequin (ma-nơ-canh)"],
  ["flat_lay", "Trải phẳng"],
  ["hanger", "Treo móc"],
]);
export const FASHION_ONLY_PRESENTATIONS = ["mannequin", "flat_lay", "hanger"];
export const PEOPLE_PRESENTATIONS = ["hands", "model_female", "model_male"];
export interface StylePreset extends Option {
  hint: string;
  color: string; // mẫu màu tạm; `image` để trống cho tới khi Anh có ảnh minh họa thật
  image?: string;
}
export const STYLE_PRESETS: StylePreset[] = [
  { code: "white_clean", label: "Trắng sạch", hint: "Nền trắng, sáng rõ", color: "#FFFFFF" },
  {
    code: "bright_modern",
    label: "Sáng, hiện đại",
    hint: "Sáng, gọn, trẻ trung",
    color: "#EAF2FF",
  },
  { code: "warm_cozy", label: "Ấm áp, ấm cúng", hint: "Tông ấm, gần gũi", color: "#F6DFC4" },
  {
    code: "luxury_dark",
    label: "Sang trọng, tối",
    hint: "Tối, nổi bật, cao cấp",
    color: "#1E1B1A",
  },
  { code: "pastel_cute", label: "Pastel dễ thương", hint: "Màu nhẹ, đáng yêu", color: "#F9D5E5" },
  {
    code: "natural_outdoor",
    label: "Tự nhiên, ngoài trời",
    hint: "Cây cỏ, ánh sáng tự nhiên",
    color: "#CFE8C4",
  },
  {
    code: "team_choice",
    label: "Để đội ngũ chọn",
    hint: "Đội ngũ chọn phong cách hợp nhất",
    color: "#E4E7EB",
  },
];
export const PLACEMENTS: Option[] = o([
  ["listing", "Đăng sản phẩm"],
  ["feed", "Bài đăng (feed)"],
  ["story", "Story, Reels"],
  ["banner", "Banner ngang"],
]);
export const VIDEO_TYPES: Option[] = o([
  ["intro", "Giới thiệu sản phẩm"],
  ["demo", "Trình diễn cách dùng"],
  ["creative_ad", "Quảng cáo sáng tạo"],
  ["closeup", "Cận cảnh sản phẩm"],
  ["team_choice", "Để đội ngũ chọn"],
]);
export const OPENING_STYLES: Option[] = o([
  ["problem_solution", "Nêu vấn đề rồi giải pháp"],
  ["feature_first", "Mở bằng điểm nổi bật"],
  ["before_after", "Trước và sau"],
  ["unboxing_closeup", "Mở hộp, cận cảnh"],
  ["lifestyle_use", "Cảnh đời thường đang dùng"],
  ["team_choice", "Để đội ngũ chọn"],
]);
export const AUDIO_MODES: Option[] = o([
  ["silent", "Không âm thanh"],
  ["music_only", "Chỉ nhạc nền"],
  ["voiceover_music", "Giọng đọc và nhạc nền"],
  ["voiceover_only", "Chỉ giọng đọc"],
]);
export const SCRIPT_MODES: Option[] = o([
  ["team_writes", "Đội ngũ viết lời thoại"],
  ["customer_provides", "Tôi tự viết lời thoại"],
]);
export const CTA_TYPES: Option[] = o([
  ["buy_now", "Mua ngay"],
  ["message_shop", "Nhắn tin cho shop"],
  ["follow_shop", "Theo dõi shop"],
  ["see_more", "Xem thêm"],
  ["promo", "Khuyến mãi (nhập nội dung)"],
  ["custom", "Tự nhập"],
  ["none", "Không có"],
  ["team_choice", "Để đội ngũ chọn"],
]);
export const MIX_KINDS: Option[] = o([
  ["cover", "Ảnh bìa"],
  ["detail", "Ảnh chi tiết"],
  ["lifestyle", "Ảnh đời thường"],
]);
export const RISK_FLAGS: Option[] = o([
  ["demo_video", "Video trình diễn"],
  ["add_logo", "Chèn logo"],
  ["overlay_text", "Có chữ chèn"],
  ["fashion_on_model", "Thời trang trên người mẫu"],
  ["low_res_input", "Ảnh gốc nhỏ"],
  ["reference_video", "Có video tham khảo"],
  ["custom_script", "Khách tự viết lời thoại"],
]);
export const riskFlagLabel = (code: string): string => optionLabel(RISK_FLAGS, code);
// Khung "Luật cố định" luôn hiện trong chi tiết đơn của đội (hợp đồng D6): đội đọc, không có prompt tự chèn.
export const FIXED_RULES_TEXT =
  "Giữ đúng màu, hình dáng, chất liệu, họa tiết, logo và chữ có sẵn trên sản phẩm; không cắt/che logo; không thêm chữ ngoài phần chữ chèn khách yêu cầu; không đổi số lượng hay phụ kiện đi kèm.";

// Nhãn tên trường + bảng mã -> nhãn, dùng cho chi tiết đơn của đội. Thứ tự mảng là thứ tự hiển thị.
// Trường mới (v2) theo thứ tự hợp đồng D2.
const FIELDS: Array<{ key: string; label: string; options?: Option[] }> = [
  { key: "form_version", label: "Phiên bản form" },
  {
    key: "rights_confirmed",
    label: "Khách đã xác nhận quyền sử dụng",
    options: [
      { code: "true", label: "Có" },
      { code: "false", label: "Không" },
    ],
  },
  { key: "product_name", label: "Tên sản phẩm" },
  { key: "product_type", label: "Ngành hàng, loại sản phẩm" },
  { key: "selling_points", label: "Điểm bán chính" },
  { key: "colors_materials", label: "Màu sắc, chất liệu thật" },
  { key: "product_size", label: "Kích thước thật" },
  { key: "presentation_type", label: "Cách thể hiện sản phẩm", options: PRESENTATION_TYPES },
  { key: "purpose", label: "Dùng đăng ở đâu", options: PURPOSES },
  { key: "placement", label: "Định dạng đăng", options: PLACEMENTS },
  { key: "aspect_ratio", label: "Tỉ lệ khung" },
  { key: "image_role", label: "Loại ảnh cần", options: IMAGE_ROLES },
  { key: "mix_allocation", label: "Số ảnh theo từng loại" },
  { key: "input_angles", label: "Góc ảnh khách đã tải", options: INPUT_ANGLES },
  { key: "min_input_side_px", label: "Cạnh ngắn ảnh gốc nhỏ nhất (px, khách báo)" },
  { key: "style_preset", label: "Phong cách", options: STYLE_PRESETS },
  { key: "video_type", label: "Kiểu video", options: VIDEO_TYPES },
  { key: "duration_seconds", label: "Độ dài video (giây)" },
  { key: "opening_style", label: "Cảnh mở đầu (kiểu)", options: OPENING_STYLES },
  { key: "pace", label: "Nhịp video", options: PACES },
  { key: "opening_scene", label: "Ghi chú cảnh mở đầu" },
  { key: "key_message", label: "Thông điệp chính" },
  { key: "voiceover_or_text", label: "Lời thoại hoặc chữ chèn" },
  { key: "audio_mode", label: "Âm thanh", options: AUDIO_MODES },
  { key: "music", label: "Nhạc nền", options: MUSICS },
  { key: "voice", label: "Giọng đọc", options: VOICES },
  { key: "script_mode", label: "Lời thoại", options: SCRIPT_MODES },
  { key: "script_text", label: "Nội dung lời thoại" },
  { key: "subtitles", label: "Phụ đề", options: SUBTITLES },
  { key: "cta_type", label: "Kêu gọi cuối video", options: CTA_TYPES },
  { key: "cta", label: "Nội dung kêu gọi" },
  { key: "background", label: "Nền, bối cảnh", options: BACKGROUNDS },
  { key: "lighting", label: "Ánh sáng", options: LIGHTINGS },
  { key: "tone", label: "Tông màu", options: TONES },
  { key: "model_type", label: "Người mẫu", options: MODEL_TYPES },
  { key: "style_notes", label: "Mô tả thêm về phong cách" },
  { key: "reference_urls", label: "Link mẫu" },
  { key: "overlay_text", label: "Chữ chèn trên hình (đúng từng chữ)" },
  { key: "overlay_position", label: "Vị trí chữ chèn", options: OVERLAY_POSITIONS },
  { key: "logo_mode", label: "Logo", options: LOGO_MODES },
  { key: "must_keep_notes", label: "Chữ, logo, chi tiết phải giữ nguyên" },
  { key: "avoid_options", label: "Không được làm thêm", options: AVOID_OPTIONS },
  { key: "must_avoid_notes", label: "Điều không được làm (ghi thêm)" },
  { key: "customer_notes", label: "Lưu ý khác của khách" },
];

// Khóa đã biết nhưng không in thành dòng: cờ hiện bằng chip, id file hiện thành nhãn vai trò cạnh tên file.
const NOT_ROWS = new Set([
  "risk_flags",
  "primary_file_id",
  "logo_file_id",
  "reference_file_ids",
  "reference_video_file_id",
]);
// Đơn v2: dữ liệu dẫn xuất / server tự điền, ẩn khỏi bảng (hợp đồng D6).
const DERIVED_V2 = new Set(["background", "lighting", "tone", "model_type", "key_message"]);

const text = (v: unknown): string =>
  Array.isArray(v)
    ? v.map(text).filter(Boolean).join(", ")
    : v == null
      ? ""
      : typeof v === "object"
        ? Object.entries(v as Record<string, unknown>)
            .filter(([, n]) => n)
            .map(([k, n]) => `${optionLabel(MIX_KINDS, k)} ${text(n)}`)
            .join(", ")
        : String(v);

export const formVersionOf = (form: Record<string, unknown>): number =>
  form.form_version === 2 ? 2 : 1;

// Dòng hiển thị của form một đơn cho đội: theo thứ tự cố định, mã lạ (API mới hơn Web) hiện nguyên mã.
// Đơn v1 (không có form_version) hiện đúng như trước, không thêm dòng mới.
function formRows(form: Record<string, unknown>): Array<[string, string, string]> {
  const v2 = formVersionOf(form) === 2;
  const known = new Set(FIELDS.map((f) => f.key));
  const rows: Array<[string, string, string]> = [];
  for (const f of FIELDS) {
    if (!(f.key in form) || NOT_ROWS.has(f.key) || (v2 && DERIVED_V2.has(f.key))) continue;
    const label = (code: string) => (f.options ? optionLabel(f.options, code) : code);
    const v = form[f.key];
    rows.push([
      f.key,
      f.label,
      Array.isArray(v)
        ? v.map((c) => label(text(c))).join(", ")
        : f.options
          ? label(text(v))
          : text(v),
    ]);
  }
  for (const [k, v] of Object.entries(form))
    if (!known.has(k) && !NOT_ROWS.has(k)) rows.push([k, humanizeCode(k), text(v)]);
  return rows;
}

export function formEntries(form: Record<string, unknown>): Array<[string, string]> {
  return formRows(form).map(([, label, value]) => [label, value]);
}

// Nhóm hiển thị cho khách ở chi tiết đơn, chia giống form đặt đơn V2.
const GROUP_OF: Record<string, string> = {
  product_name: "Sản phẩm",
  product_type: "Sản phẩm",
  selling_points: "Sản phẩm",
  colors_materials: "Sản phẩm",
  product_size: "Sản phẩm",
  presentation_type: "Sản phẩm",
  purpose: "Đăng ở đâu và loại nội dung",
  placement: "Đăng ở đâu và loại nội dung",
  aspect_ratio: "Đăng ở đâu và loại nội dung",
  image_role: "Đăng ở đâu và loại nội dung",
  mix_allocation: "Đăng ở đâu và loại nội dung",
  video_type: "Đăng ở đâu và loại nội dung",
  duration_seconds: "Đăng ở đâu và loại nội dung",
  style_preset: "Phong cách và nội dung",
  style_notes: "Phong cách và nội dung",
  reference_urls: "Phong cách và nội dung",
  overlay_text: "Phong cách và nội dung",
  overlay_position: "Phong cách và nội dung",
  logo_mode: "Phong cách và nội dung",
  avoid_options: "Phong cách và nội dung",
  opening_style: "Video",
  opening_scene: "Video",
  pace: "Video",
  audio_mode: "Video",
  music: "Video",
  voice: "Video",
  script_mode: "Video",
  script_text: "Video",
  subtitles: "Video",
  cta_type: "Video",
  cta: "Video",
};
const GROUP_ORDER = [
  "Sản phẩm",
  "Đăng ở đâu và loại nội dung",
  "Phong cách và nội dung",
  "Video",
  "Lưu ý khác",
];
const NOT_FOR_CUSTOMER = new Set([
  "form_version",
  "rights_confirmed",
  "min_input_side_px",
  "input_angles",
]);

export function formGroups(
  form: Record<string, unknown>,
): Array<{ title: string; rows: Array<[string, string]> }> {
  const map = new Map<string, Array<[string, string]>>(GROUP_ORDER.map((t) => [t, []]));
  for (const [key, label, value] of formRows(form)) {
    if (NOT_FOR_CUSTOMER.has(key) || !value) continue;
    map.get(GROUP_OF[key] ?? "Lưu ý khác")?.push([label, value]);
  }
  return GROUP_ORDER.flatMap((title) => {
    const rows = map.get(title) ?? [];
    return rows.length ? [{ title, rows }] : [];
  });
}

// Cờ rủi ro server đã tính (form.risk_flags), nhãn tiếng Việt; mã lạ hiện nguyên mã.
export function riskChips(form: Record<string, unknown>): string[] {
  return Array.isArray(form.risk_flags)
    ? form.risk_flags.filter((c): c is string => typeof c === "string").map(riskFlagLabel)
    : [];
}

// Vai trò của một file khách gửi theo form (hợp đồng D6); còn lại là ảnh sản phẩm.
export function fileRoleLabel(form: Record<string, unknown>, fileID: string): string {
  if (form.primary_file_id === fileID) return "Ảnh chuẩn màu";
  if (form.logo_file_id === fileID) return "Logo";
  if (form.reference_video_file_id === fileID) return "Video tham khảo";
  if (Array.isArray(form.reference_file_ids) && form.reference_file_ids.includes(fileID))
    return "Ảnh mẫu";
  return "Ảnh sản phẩm";
}
