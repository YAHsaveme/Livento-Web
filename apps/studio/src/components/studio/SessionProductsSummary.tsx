import { Package } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../api";
import type { StreamSession } from "../../types";

// Shown in the Studio project editor so the person sees, where they prepare the session, which products
// KOL AI will talk about, and can jump to the Products tab to change them.
export function SessionProductsSummary({
  stream,
  onManage,
}: {
  stream: Pick<StreamSession, "id" | "tenant_id">;
  onManage: () => void;
}) {
  const [items, setItems] = useState<Array<{ id: string; name: string; note: string }> | null>(
    null,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setItems(null);
    setFailed(false);
    void (async () => {
      try {
        const [products, chosen] = await Promise.all([
          api.listProducts(stream.tenant_id, true),
          api.getSessionProducts(stream.tenant_id, stream.id),
        ]);
        const byID = new Map(products.map((product) => [product.id, product]));
        const rows = chosen.product_ids.map((id) => {
          const product = byID.get(id);
          if (!product) return { id, name: "Sản phẩm đã xóa", note: "AI không dùng" };
          const usable = product.status === "active" || product.status === "out_of_stock";
          const note = !usable
            ? "AI chưa dùng (nháp hoặc đã lưu trữ)"
            : product.approved_claims === 0
              ? "chưa có điều nào được duyệt"
              : "";
          return { id, name: product.name, note };
        });
        if (live) setItems(rows);
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [stream.id, stream.tenant_id]);

  return (
    <section className="session-products-summary" aria-label="Sản phẩm của phiên">
      <div className="session-products-head">
        <strong>
          <Package size={15} aria-hidden="true" /> Sản phẩm của phiên
          {items ? ` (${items.length})` : ""}
        </strong>
        <button type="button" className="session-products-link" onClick={onManage}>
          {items && items.length > 0 ? "Đổi sản phẩm" : "Chọn sản phẩm"}
        </button>
      </div>
      {failed && <small>Chưa tải được danh sách sản phẩm của phiên.</small>}
      {items === null && !failed && <small>Đang tải…</small>}
      {items && items.length === 0 && (
        <small className="session-products-empty">
          Chưa chọn sản phẩm nào. KOL AI chưa có gì để giới thiệu trong phiên này.
        </small>
      )}
      {items && items.length > 0 && (
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              {item.name}
              {item.note && <small className="session-products-note"> · {item.note}</small>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
