export function validateEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function passwordStrength(password: string) {
  let score = 0;
  if (password.length >= 12 && password.length <= 128) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

export function readableAuthError(error: unknown) {
  const details = error && typeof error === "object" ? error : {};
  const message = "message" in details ? String(details.message) : String(error ?? "");
  const code = "code" in details ? String(details.code) : "";
  const status =
    "status" in details
      ? Number(details.status)
      : Number(message.match(/\b(400|401|403|409|422|429)\b/)?.[1]);
  const text = `${code} ${message}`.toLowerCase();
  if (status === 429 || /rate.?limit|too many|throttl/.test(text))
    return "Bạn thử quá nhiều lần. Hãy đợi một lúc rồi thử lại.";
  if (status === 401) return "Email hoặc mật khẩu chưa chính xác.";
  if (status === 409) return "Email này đã được sử dụng.";
  if (/[à-ỹ]/i.test(message)) return message;
  if (status === 403 || /forbidden|access.denied/.test(text))
    return "Bạn chưa có quyền thực hiện yêu cầu này. Hãy đăng nhập lại hoặc liên hệ Livento.";
  if (status === 400 || status === 422 || /validation|invalid.input/.test(text))
    return "Thông tin chưa hợp lệ. Hãy kiểm tra lại thông tin đã nhập.";
  if (/network|failed to fetch|fetch failed|load failed|timeout|kết nối|mất mạng/.test(text))
    return "Chưa thể kết nối. Hãy kiểm tra mạng rồi thử lại.";
  return "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";
}

export function safeReturnPath(value: string | null, fallback = "/studio") {
  const origin = "https://livento.invalid";
  const localPath = (path: string | null): string | null => {
    if (
      !path ||
      !path.startsWith("/") ||
      path.startsWith("//") ||
      /[\\\u0000-\u001f\u007f]/.test(path)
    )
      return null;
    try {
      const destination = new URL(path, origin);
      const normalized = destination.pathname + destination.search + destination.hash;
      // Dot-segment normalization can expose a leading double slash in the returned path.
      return destination.origin === origin && !normalized.startsWith("//") ? normalized : null;
    } catch {
      return null;
    }
  };
  return localPath(value) ?? localPath(fallback) ?? "/studio";
}

export function workspaceSlug(value: string) {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const slug = normalized
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 44);
  return `${slug || "workspace"}-${crypto.randomUUID().slice(0, 6)}`;
}

export const passwordRuleMessage =
  "Mật khẩu cần 12-128 ký tự và ít nhất ba nhóm: chữ thường, chữ hoa, số hoặc ký hiệu.";

// Mirrors the auth API: 12-128 characters (runes, not UTF-16 units) and at least three of
// four groups. The server stays the authority; this only avoids a wasted round trip.
export function meetsServerPasswordRule(password: string) {
  const length = Array.from(password).length;
  if (length < 12 || length > 128) return false;
  const groups = [/\p{Ll}/u, /\p{Lu}/u, /\p{Nd}/u, /[^\p{L}\p{Nd}]/u].filter((g) =>
    g.test(password),
  ).length;
  return groups >= 3;
}

export function validateResetForm(input: { code: string; password: string; confirmation: string }) {
  if (!/^\d{6}$/.test(input.code)) return "Nhập mã 6 chữ số trong email.";
  if (!meetsServerPasswordRule(input.password)) return passwordRuleMessage;
  if (input.password !== input.confirmation) return "Mật khẩu xác nhận chưa khớp.";
  return "";
}

// Maps reset-password failures by status; never shows server text (may be English/internal).
export function resetFailureMessage(error: unknown) {
  const status = error instanceof Error && "status" in error ? Number(error.status) : 0;
  if (status === 401) return "Mã không đúng hoặc đã hết hạn. Hãy kiểm tra mã hoặc gửi lại.";
  if (status === 400) return `Thông tin chưa hợp lệ. ${passwordRuleMessage}`;
  if (status === 404) return "Không thể hoàn tất yêu cầu này. Hãy chọn Gửi lại mã để nhận mã mới.";
  if (status === 429) return "Bạn thử quá nhiều lần. Hãy đợi một phút rồi thử lại.";
  return "Hệ thống tạm thời chưa phản hồi. Dữ liệu bạn nhập vẫn được giữ, hãy thử lại sau ít phút.";
}
