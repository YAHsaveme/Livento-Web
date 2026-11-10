import { formatCredit } from "@livento/web-contract";
import { api } from "../api";

export function csvCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
export function saveDataFile(content: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function exportWorkspaceData(tenantID: string): Promise<void> {
  const data: Record<string, unknown[]> = {};
  let bytes = 0;
  const resourceNames = ["products", "variants", "claims", "scripts", "sessions"];
  for (const resource of resourceNames) {
    const records: unknown[] = [];
    let cursor = "";
    const seen = new Set<string>();
    do {
      const page = await api.request<{ records: unknown[]; next_cursor: string }>(
        `/workspaces/${encodeURIComponent(tenantID)}/billing/data-export?resource=${resource}${cursor ? `&after=${encodeURIComponent(cursor)}` : ""}`,
        { signal: AbortSignal.timeout(20_000) },
      );
      if (!Array.isArray(page.records) || typeof page.next_cursor !== "string")
        throw new Error("Dữ liệu xuất chưa hợp lệ. Vui lòng thử lại.");
      bytes += new TextEncoder().encode(JSON.stringify(page.records)).byteLength;
      if (bytes > 50 * 1024 * 1024)
        throw new Error(
          "Dữ liệu vượt 50 MB. Vui lòng liên hệ hỗ trợ để xuất tệp lớn; chưa có tệp nào bị cắt ngắn.",
        );
      records.push(...page.records);
      cursor = page.next_cursor;
      if (cursor && seen.has(cursor))
        throw new Error("Phân trang bị lặp; chưa tạo tệp thiếu dữ liệu.");
      seen.add(cursor);
    } while (cursor);
    data[resource] = records;
  }
  saveDataFile(
    JSON.stringify(
      {
        scope: "workspace_catalog_saved_scripts_and_sessions",
        tenant_id: tenantID,
        generated_at: new Date().toISOString(),
        ...data,
      },
      null,
      2,
    ),
    "livento-workspace-data.json",
    "application/json;charset=utf-8",
  );
}

export async function exportPaymentsCSV(tenantID: string): Promise<void> {
  const rows = [
    [
      "Mã giao dịch",
      "Gói",
      "Số tiền VND",
      "Trạng thái",
      "Tạo lúc",
      "Thanh toán lúc",
      "Phút live theo đơn",
    ],
  ];
  let offset = 0;
  for (;;) {
    const page = await api.request<{
      orders: Array<{
        id: string;
        plan_code: string;
        amount_vnd: number;
        status: string;
        created_at: string;
        paid_at: string | null;
        credit_grant_ms: number;
      }>;
      has_more: boolean;
    }>(`/workspaces/${encodeURIComponent(tenantID)}/billing/orders?limit=100&offset=${offset}`, {
      signal: AbortSignal.timeout(20_000),
    });
    for (const row of page.orders)
      rows.push([
        row.id,
        row.plan_code,
        String(row.amount_vnd),
        row.status,
        row.created_at,
        row.paid_at || "",
        formatCredit(row.credit_grant_ms),
      ]);
    if (!page.has_more) break;
    offset += 100;
    if (offset > 100000)
      throw new Error("Danh sách quá lớn. Liên hệ hỗ trợ; chưa tạo tệp thiếu dữ liệu.");
  }
  saveDataFile(
    "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n"),
    "livento-payments.csv",
    "text/csv;charset=utf-8",
  );
}
