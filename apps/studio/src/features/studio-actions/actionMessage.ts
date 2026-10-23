export function actionSuccessMessage(key: string, label: string, result?: unknown): string {
  const data = result as { status?: string; stream?: { status?: string } } | undefined;
  if (key === "studio-go-live" || key === "stream-go-live")
    return (data?.stream?.status ?? data?.status) === "live"
      ? "Đã lên sóng"
      : "Đã gửi yêu cầu lên sóng";
  if (/stop|end|terminate/.test(key)) return "Đã gửi yêu cầu dừng";
  if (/save|update|edit/.test(key)) return "Đã lưu";
  if (/disconnect/.test(key)) return "Đã ngắt kết nối tài khoản";
  if (/refresh|reload|load/.test(key)) return "Đã cập nhật";
  return `Đã xử lý: ${label}`;
}
