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
  const [names, setNames] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setNames(null);
    setFailed(false);
    void (async () => {
      try {
        const [products, chosen] = await Promise.all([
          api.listProducts(stream.tenant_id, true),
          api.getSessionProducts(stream.tenant_id, stream.id),
        ]);
        const byID = new Map(products.map((product) => [product.id, product.name]));
        if (live) setNames(chosen.product_ids.map((id) => byID.get(id) || "Sản phẩm đã xóa"));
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
          {names ? ` (${names.length})` : ""}
        </strong>
        <button type="button" className="session-products-link" onClick={onManage}>
          {names && names.length > 0 ? "Đổi sản phẩm" : "Chọn sản phẩm"}
        </button>
      </div>
      {failed && <small>Chưa tải được danh sách sản phẩm của phiên.</small>}
      {names === null && !failed && <small>Đang tải…</small>}
      {names && names.length === 0 && (
        <small className="session-products-empty">
          Chưa chọn sản phẩm nào. KOL AI chưa có gì để giới thiệu trong phiên này.
        </small>
      )}
      {names && names.length > 0 && (
        <ul>
          {names.map((name, index) => (
            <li key={`${name}-${index}`}>{name}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
