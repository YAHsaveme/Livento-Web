import { api } from "../api";

export async function downloadOwnData(path: string, filename: string, mime: string): Promise<void> {
  if (!api.token && !(await api.refreshSession())) throw new Error("Vui lòng đăng nhập lại.");
  const request = () =>
    fetch(`${api.baseURL}${path}`, {
      credentials: "include",
      headers: { Authorization: `Bearer ${api.token}` },
      signal: AbortSignal.timeout(20_000),
    });
  let response = await request();
  if (response.status === 401 && (await api.refreshSession())) response = await request();
  if (!response.ok || !(response.headers.get("content-type") || "").includes(mime))
    throw new Error(
      response.status === 409
        ? "Biên nhận chỉ có sau khi thanh toán được xác nhận."
        : "Chưa tải được tệp. Vui lòng thử lại.",
    );
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
