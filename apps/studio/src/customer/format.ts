export function formatVND(value: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(value)}đ`;
}

export { safeReturnPath, workspaceSlug } from "@livento/web-contract";
