export function canEditAIHost(role: string | undefined): boolean {
  return role === "owner" || role === "admin";
}

export function aiHostProfileError(name: string, description: string): string {
  const length = Array.from(name.trim()).length;
  if (length < 2 || length > 120) return "Tên người dẫn cần có từ 2 đến 120 ký tự.";
  if (Array.from(description.trim()).length > 500) return "Mô tả tối đa 500 ký tự.";
  return "";
}

export function aiHostSaveError(error: unknown): string {
  const status = (error as { status?: number } | null)?.status;
  if (status === 403) return "Bạn cần quyền chủ sở hữu hoặc quản trị viên để đổi tên người dẫn.";
  if (status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (status === 404) return "Không tìm thấy người dẫn này. Vui lòng tải lại danh sách.";
  if (status === 429) return "Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi lưu lại.";
  if (status && status >= 400 && status < 500)
    return "Chưa lưu được. Vui lòng kiểm tra tên và mô tả rồi thử lại.";
  return "Chưa lưu được người dẫn. Vui lòng thử lại sau ít phút.";
}
