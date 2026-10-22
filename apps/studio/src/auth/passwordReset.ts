export function validateResetForm(input: {
  code: string;
  password: string;
  confirmation: string;
}): string {
  if (!/^\d{6}$/.test(input.code)) return "Nhập mã 6 chữ số trong email.";
  if (input.password.length < 12 || input.password.length > 128)
    return "Mật khẩu cần từ 12 đến 128 ký tự.";
  if (input.password !== input.confirmation) return "Mật khẩu xác nhận chưa khớp.";
  return "";
}

export function resetErrorMessage(status: number | undefined, fallback: string): string {
  return status === 401 || status === 400
    ? "Mã không đúng hoặc đã hết hạn. Hãy kiểm tra mã hoặc gửi lại."
    : fallback;
}
