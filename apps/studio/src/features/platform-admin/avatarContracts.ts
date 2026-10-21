// Avatar catalog admin contract. Parsers are strict; the form rules mirror the server rules in
// AVATAR_ADMIN_DESIGN (the server stays the authority). provider_ref is an admin-only value: it is
// parsed for the edit form and never rendered in lists, messages or logs.
import { isAdminTimestamp } from "./contracts.ts";

export const avatarStatuses = ["hidden", "active", "retired"] as const;
export type AvatarStatus = (typeof avatarStatuses)[number];
export const avatarKinds = ["lemonslice_agent", "lemonslice_image"] as const;
export type AvatarKind = (typeof avatarKinds)[number];
export const avatarGenders = ["male", "female"] as const;
export const avatarLanguages = ["vi", "en"] as const;
export const avatarTiers = ["standard", "premium"] as const;

export interface Avatar {
  id: string;
  slug: string;
  display_name: string;
  gender: (typeof avatarGenders)[number];
  language: (typeof avatarLanguages)[number];
  thumbnail_url: string | null;
  kind: AvatarKind;
  provider_ref: string;
  suggested_voice_id: string | null;
  sample_line: string;
  tier: (typeof avatarTiers)[number];
  status: AvatarStatus;
  sort_order: number;
  min_plan_code: string | null;
  // True once a host config or a session cast member points at this avatar (server-computed).
  in_use: boolean;
  created_at: string;
  updated_at: string;
}
export interface AvatarHistoryEntry {
  action: "create" | "update" | "status";
  operator: string;
  reason: string;
  created_at: string;
}
export interface AvatarDetail {
  avatar: Avatar;
  history: AvatarHistoryEntry[];
}
export interface AvatarForm {
  slug: string;
  display_name: string;
  gender: string;
  language: string;
  kind: string;
  provider_ref: string;
  suggested_voice_id: string;
  sample_line: string;
  thumbnail_url: string;
  tier: string;
  sort_order: string;
  min_plan_code: string;
  reason: string;
}
export type AvatarFormField = keyof AvatarForm;

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const runes = (v: string) => [...v].length;
const hasControl = (v: string) => /[\p{C}\p{Zl}\p{Zp}]/u.test(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);

export const avatarSlugPattern = /^[a-z][a-z0-9-]{1,79}$/;
export const avatarAgentPattern = /^agent_[0-9a-f]{16}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isAvatarUUID = (v: unknown): v is string =>
  typeof v === "string" && uuidPattern.test(v);

// Only https, no credentials, bounded length. Anything else is never given to an <img>.
export function safeThumbnailUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function avatarFormErrors(
  form: AvatarForm,
  mode: "create" | "edit",
): Partial<Record<AvatarFormField, string>> {
  const errors: Partial<Record<AvatarFormField, string>> = {};
  if (mode === "create" && !avatarSlugPattern.test(form.slug))
    errors.slug =
      "Mã định danh gồm 2–80 ký tự: chữ thường, số, dấu gạch ngang; bắt đầu bằng chữ cái.";
  const name = form.display_name.trim();
  if (runes(name) < 1 || runes(name) > 120 || hasControl(name))
    errors.display_name = "Tên hiển thị từ 1 đến 120 ký tự.";
  if (!oneOf(avatarGenders, form.gender)) errors.gender = "Chọn giới tính.";
  if (!oneOf(avatarLanguages, form.language)) errors.language = "Chọn ngôn ngữ.";
  if (!oneOf(avatarKinds, form.kind)) errors.kind = "Chọn loại avatar.";
  else if (form.kind === "lemonslice_agent" && !avatarAgentPattern.test(form.provider_ref))
    errors.provider_ref = "Mã agent có dạng agent_ và 16 ký tự hex (0-9, a-f).";
  else if (
    form.kind === "lemonslice_image" &&
    (form.provider_ref.length > 2048 || !safeThumbnailUrl(form.provider_ref))
  )
    errors.provider_ref = "Địa chỉ ảnh phải là đường dẫn https hợp lệ, không quá 2048 ký tự.";
  const voice = form.suggested_voice_id.trim();
  if (voice && (runes(voice) > 128 || hasControl(voice)))
    errors.suggested_voice_id = "Giọng gợi ý tối đa 128 ký tự, không có ký tự điều khiển.";
  const line = form.sample_line.trim();
  if (
    runes(line) < 1 ||
    runes(line) > 1000 ||
    /[\p{Cc}\p{Zl}\p{Zp}]/u.test(line.replace(/\n/g, " "))
  )
    errors.sample_line = "Câu mẫu từ 1 đến 1000 ký tự, không chứa ký tự điều khiển.";
  if (form.thumbnail_url.trim() && !safeThumbnailUrl(form.thumbnail_url.trim()))
    errors.thumbnail_url = "Ảnh đại diện phải là đường dẫn https hợp lệ, không quá 2048 ký tự.";
  if (!oneOf(avatarTiers, form.tier)) errors.tier = "Chọn hạng.";
  if (!/^\d{1,4}$/.test(form.sort_order.trim()))
    errors.sort_order = "Thứ tự là số nguyên từ 0 đến 9999.";
  const plan = form.min_plan_code.trim();
  if (plan && (runes(plan) > 64 || /[\s\p{C}]/u.test(plan)))
    errors.min_plan_code =
      "Mã gói không chứa khoảng trắng, tối đa 64 ký tự. Để trống nếu áp dụng mọi gói.";
  const reason = form.reason.trim();
  if (runes(reason) < 3 || runes(reason) > 64 || hasControl(reason))
    errors.reason = "Lý do từ 3 đến 64 ký tự.";
  return errors;
}

export const emptyAvatarForm = (): AvatarForm => ({
  slug: "",
  display_name: "",
  gender: "female",
  language: "vi",
  kind: "lemonslice_agent",
  provider_ref: "",
  suggested_voice_id: "",
  sample_line: "",
  thumbnail_url: "",
  tier: "standard",
  sort_order: "100",
  min_plan_code: "",
  reason: "",
});
export const avatarToForm = (a: Avatar): AvatarForm => ({
  slug: a.slug,
  display_name: a.display_name,
  gender: a.gender,
  language: a.language,
  kind: a.kind,
  provider_ref: a.provider_ref,
  suggested_voice_id: a.suggested_voice_id ?? "",
  sample_line: a.sample_line,
  thumbnail_url: a.thumbnail_url ?? "",
  tier: a.tier,
  sort_order: String(a.sort_order),
  min_plan_code: a.min_plan_code ?? "",
  reason: "",
});

// Duplicate = new row from an existing one: same look, but a fresh slug and agent are required.
export const avatarDuplicateForm = (a: Avatar): AvatarForm => ({
  ...avatarToForm(a),
  slug: "",
  provider_ref: "",
  reason: "",
});

export interface AvatarWriteBody {
  slug?: string;
  display_name: string;
  gender: string;
  language: string;
  kind: string;
  provider_ref: string;
  suggested_voice_id: string | null;
  sample_line: string;
  thumbnail_url: string | null;
  tier: string;
  sort_order: number;
  min_plan_code: string | null;
  reason: string;
  expected_updated_at?: string;
}
// Throws AVATAR_FORM_INVALID when the form breaks a rule; otherwise returns the exact body to send.
export function avatarWriteBody(
  form: AvatarForm,
  mode: "create" | "edit",
  expectedUpdatedAt?: string,
): AvatarWriteBody {
  if (Object.keys(avatarFormErrors(form, mode)).length) throw new Error("AVATAR_FORM_INVALID");
  const body: AvatarWriteBody = {
    display_name: form.display_name.trim(),
    gender: form.gender,
    language: form.language,
    kind: form.kind,
    provider_ref: form.provider_ref,
    suggested_voice_id: form.suggested_voice_id.trim() || null,
    sample_line: form.sample_line.trim(),
    thumbnail_url: form.thumbnail_url.trim() || null,
    tier: form.tier,
    sort_order: Number(form.sort_order),
    min_plan_code: form.min_plan_code.trim() || null,
    reason: form.reason.trim(),
  };
  if (mode === "create") body.slug = form.slug;
  else {
    if (!expectedUpdatedAt || !isAdminTimestamp(expectedUpdatedAt))
      throw new Error("AVATAR_FORM_INVALID");
    body.expected_updated_at = expectedUpdatedAt;
  }
  return body;
}
export interface AvatarStatusBody {
  status: AvatarStatus;
  expected_updated_at: string;
  reason: string;
}
export function avatarStatusBody(
  status: AvatarStatus,
  expectedUpdatedAt: string,
  reason: string,
): AvatarStatusBody {
  reason = reason.trim();
  if (
    !oneOf(avatarStatuses, status) ||
    !isAdminTimestamp(expectedUpdatedAt) ||
    runes(reason) < 3 ||
    runes(reason) > 64 ||
    hasControl(reason)
  )
    throw new Error("AVATAR_FORM_INVALID");
  return { status, expected_updated_at: expectedUpdatedAt, reason };
}

const nullableString = (v: unknown): v is string | null => v === null || typeof v === "string";
export function parseAvatar(value: unknown): Avatar {
  if (!isObject(value)) throw new Error("INVALID_AVATAR");
  const v = value;
  if (
    !isAvatarUUID(v.id) ||
    typeof v.slug !== "string" ||
    !avatarSlugPattern.test(v.slug) ||
    typeof v.display_name !== "string" ||
    !v.display_name ||
    !oneOf(avatarGenders, v.gender) ||
    !oneOf(avatarLanguages, v.language) ||
    !nullableString(v.thumbnail_url) ||
    !oneOf(avatarKinds, v.kind) ||
    typeof v.provider_ref !== "string" ||
    !v.provider_ref ||
    !nullableString(v.suggested_voice_id) ||
    typeof v.sample_line !== "string" ||
    !oneOf(avatarTiers, v.tier) ||
    !oneOf(avatarStatuses, v.status) ||
    !Number.isSafeInteger(v.sort_order) ||
    (v.sort_order as number) < 0 ||
    (v.sort_order as number) > 9999 ||
    !nullableString(v.min_plan_code) ||
    typeof v.in_use !== "boolean" ||
    !isAdminTimestamp(v.created_at) ||
    !isAdminTimestamp(v.updated_at)
  )
    throw new Error("INVALID_AVATAR");
  // Project known fields only; anything else the server adds never reaches the UI.
  return {
    id: v.id.toLowerCase(),
    slug: v.slug,
    display_name: v.display_name,
    gender: v.gender,
    language: v.language,
    thumbnail_url: v.thumbnail_url,
    kind: v.kind,
    provider_ref: v.provider_ref,
    suggested_voice_id: v.suggested_voice_id,
    sample_line: v.sample_line,
    tier: v.tier,
    status: v.status,
    sort_order: v.sort_order as number,
    min_plan_code: v.min_plan_code,
    in_use: v.in_use,
    created_at: v.created_at,
    updated_at: v.updated_at,
  };
}
// Single-avatar write responses: {avatar: {...}}.
export function parseAvatarEnvelope(value: unknown): Avatar {
  if (!isObject(value) || !("avatar" in value)) throw new Error("INVALID_AVATAR");
  return parseAvatar(value.avatar);
}
export function parseAvatarList(value: unknown): Avatar[] {
  if (!isObject(value) || !Array.isArray(value.items) || value.items.length > 500)
    throw new Error("INVALID_AVATAR_LIST");
  const items = value.items.map(parseAvatar);
  if (new Set(items.map((a) => a.id)).size !== items.length) throw new Error("INVALID_AVATAR_LIST");
  return items;
}
export function parseAvatarDetail(value: unknown): AvatarDetail {
  if (!isObject(value) || !Array.isArray(value.history) || value.history.length > 100)
    throw new Error("INVALID_AVATAR");
  const history = value.history.map((h): AvatarHistoryEntry => {
    if (
      !isObject(h) ||
      !oneOf(["create", "update", "status"] as const, h.action) ||
      typeof h.operator !== "string" ||
      typeof h.reason !== "string" ||
      !isAdminTimestamp(h.created_at)
    )
      throw new Error("INVALID_AVATAR");
    return { action: h.action, operator: h.operator, reason: h.reason, created_at: h.created_at };
  });
  return { avatar: parseAvatar(value.avatar), history };
}

// Status transitions and the activation precondition (server re-checks both).
export const avatarStatusLabel: Record<AvatarStatus, string> = {
  active: "Đang dùng",
  hidden: "Đang ẩn",
  retired: "Đã gỡ",
};
export const avatarGenderLabel = { male: "Nam", female: "Nữ" } as const;
export const avatarLanguageLabel = { vi: "Tiếng Việt", en: "Tiếng Anh" } as const;
export const avatarTierLabel = { standard: "Tiêu chuẩn", premium: "Cao cấp" } as const;
export function avatarActivationBlocker(a: Avatar): string {
  if (!a.thumbnail_url) return "Cần có ảnh đại diện trước khi bật.";
  if (!a.sample_line.trim()) return "Cần có câu mẫu trước khi bật.";
  return "";
}

// ----- Errors -----
export class AvatarApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  constructor(status: number, code = "") {
    super("AVATAR_REQUEST_FAILED");
    this.status = status;
    this.code = /^[A-Z][A-Z0-9_]{2,63}$/.test(code) ? code : "";
  }
}
const codeMessages: Record<string, string> = {
  AVATAR_CHANGED: "Avatar vừa được người khác sửa. Tải lại trước khi lưu.",
  AVATAR_REFERENCED_IMMUTABLE:
    "Avatar này đã được phiên dùng nên không đổi được loại và mã agent. Hãy nhân bản sang avatar mới, chuyển sang dùng, rồi gỡ avatar cũ.",
  AVATAR_LAST_ACTIVE:
    "Không thể gỡ avatar đang hoạt động cuối cùng. Hãy bật một avatar khác trước.",
  AVATAR_SLUG_TAKEN: "Mã định danh này đã có. Hãy chọn mã khác.",
  AVATAR_PLAN_UNKNOWN: "Mã gói không tồn tại.",
  AVATAR_NOT_ACTIVATABLE: "Cần có ảnh đại diện và câu mẫu trước khi bật.",
  IDEMPOTENCY_CONFLICT:
    "Yêu cầu này trùng mã thao tác nhưng nội dung đã khác. Tải lại danh sách rồi làm lại.",
  AVATAR_ADMIN_UNAVAILABLE: "Quản lý avatar chưa được bật trên máy chủ.",
  AVATAR_NOT_FOUND: "Không tìm thấy avatar. Tải lại danh sách.",
  AVATAR_INVALID: "Máy chủ từ chối dữ liệu. Kiểm tra lại các trường đã đánh dấu.",
};
export function avatarErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === "AVATAR_FORM_INVALID")
    return "Kiểm tra lại các trường đã đánh dấu.";
  if (error instanceof Error && error.message === "AVATAR_SESSION_CHANGED")
    return "Phiên quản trị đã thay đổi hoặc hết hạn. Đăng nhập lại.";
  const status = error instanceof AvatarApiError ? error.status : 0;
  const code = error instanceof AvatarApiError ? error.code : "";
  if (code && Object.hasOwn(codeMessages, code)) return codeMessages[code];
  if (status === 403 || status === 401) return "Bạn không có quyền quản lý avatar.";
  if (status === 404) return "Quản lý avatar chưa được bật hoặc không tìm thấy avatar.";
  if (status === 409) return "Dữ liệu vừa thay đổi. Tải lại danh sách rồi làm lại.";
  if (status === 429) return "Đã đạt giới hạn thao tác. Chờ một lúc rồi thử lại.";
  if (status === 400) return "Máy chủ từ chối dữ liệu. Kiểm tra lại các trường đã đánh dấu.";
  return "Chưa lưu được hoặc chưa xác định kết quả. Bấm lưu lại: hệ thống dùng cùng mã thao tác nên không tạo trùng.";
}
// Retry keeps the same Idempotency-Key only while the outcome may be unknown.
export const avatarOutcomeUncertain = (error: unknown): boolean => {
  if (!(error instanceof AvatarApiError)) return error instanceof TypeError;
  return error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500;
};
