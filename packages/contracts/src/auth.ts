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
  if (error instanceof Error) {
    if (error.message.includes("401")) return "Email hoặc mật khẩu chưa chính xác.";
    if (error.message.includes("409")) return "Email này đã được sử dụng.";
    return error.message;
  }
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
