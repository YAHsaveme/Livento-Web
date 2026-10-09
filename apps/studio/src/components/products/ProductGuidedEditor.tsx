import { Package, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "../../api";
import {
  allProductFields,
  completeness,
  parseLines,
  planClaimChanges,
  productFieldGroups,
  valuesFromClaims,
  validateFields,
} from "../../features/products/productFields";
import type { Product, ProductStatus } from "../../types";
import { ActionButton, Panel } from "../common";
import type { ProductClaim } from "../../types";

// True when the stored statements (of the form's types) differ from what this form was showing.
function hasOtherChanges(before: ProductClaim[] | undefined, now: ProductClaim[] | undefined) {
  const key = (claims: ProductClaim[] | undefined) =>
    JSON.stringify(Object.entries(valuesFromClaims(claims)).map(([type, text]) => [type, text]));
  return key(before) !== key(now);
}

const maxPrice = 100_000_000_000;
const maxStock = 1_000_000;
const money = new Intl.NumberFormat("vi-VN");

function toInt(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  return Number(value.trim());
}

type Run = (key: string, action: () => Promise<void>, success?: string) => Promise<void>;

// Add or change a product. Besides the basics it asks for the product's information in guided groups
// (features, material, benefits, how to use, offers, returns, shipping, trust, honest notes, questions),
// so the shop owner knows what to write and the AI has enough to make a lively script. Saving the form
// also approves these statements: the owner confirms once that they are true.
export function ProductGuidedEditor({
  tenantID,
  product,
  canManage,
  busy,
  messageNode,
  run,
  onSaved,
  onClose,
}: {
  tenantID: string;
  product: Product | null;
  canManage: boolean;
  busy: string;
  messageNode: ReactNode;
  run: Run;
  onSaved: (product: Product) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(product?.name || "");
  const [shortDescription, setShortDescription] = useState(product?.short_description || "");
  const [price, setPrice] = useState(product ? String(product.price_vnd) : "");
  const [stock, setStock] = useState(product ? String(product.stock) : "0");
  const [status, setStatus] = useState<ProductStatus>(product?.status || "active");
  const [sku, setSku] = useState(product?.sku || "");
  const [brand, setBrand] = useState(product?.brand || "");
  const [category, setCategory] = useState(product?.category || "");
  const [values, setValues] = useState<Record<string, string>>(() =>
    valuesFromClaims(product?.claims),
  );
  const [extra, setExtra] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  // The claims as this form last showed them. Saving compares the server against them, so a change
  // made by someone else in the meantime is reported instead of silently overwritten.
  const baseline = useRef(product?.claims);
  // A product created by an earlier, half-finished save: a retry continues on it, never creates twin.
  const createdID = useRef("");
  const [formError, setFormError] = useState("");
  const locked = busy !== "";
  const frame = useRef<HTMLDivElement>(null);
  const progress = useMemo(() => completeness(values, extra), [values, extra]);
  const priceValue = toInt(price);

  // The editor opens below the list, out of sight. Bring it into view and move keyboard focus into it.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    frame.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    frame.current?.focus({ preventScroll: true });
  }, []);

  function save() {
    const stockValue = toInt(stock);
    if (name.trim().length < 2) return setFormError("Tên sản phẩm cần ít nhất 2 ký tự.");
    if (priceValue === null || priceValue > maxPrice)
      return setFormError("Giá bán là số nguyên không âm, tối đa 100 tỷ đồng.");
    if (stockValue === null || stockValue > maxStock)
      return setFormError("Tồn kho là số nguyên không âm, tối đa 1.000.000.");
    const problem = validateFields(values, extra);
    if (problem) return setFormError(problem);
    if (!confirmed)
      return setFormError("Hãy tick xác nhận thông tin trên là đúng sự thật trước khi lưu.");
    setFormError("");
    const input = {
      name: name.trim(),
      sku: sku.trim(),
      short_description: shortDescription.trim(),
      brand: brand.trim(),
      category: category.trim(),
      price_vnd: priceValue,
      stock: stockValue,
      status,
    };
    void run(
      "product",
      async () => {
        const existingID = product?.id || createdID.current;
        const saved = existingID
          ? await api.updateProduct(tenantID, existingID, input)
          : await api.createProduct(tenantID, input);
        createdID.current = saved.id;
        const current = await api.getProduct(tenantID, saved.id);
        if (hasOtherChanges(baseline.current, current.claims)) {
          // Show what is stored now and keep nothing half-applied.
          baseline.current = current.claims;
          setValues(valuesFromClaims(current.claims));
          await onSaved(current);
          throw new Error(
            "Thông tin sản phẩm vừa được thay đổi ở nơi khác. Mình đã tải lại bản mới nhất; hãy xem lại rồi bấm Lưu một lần nữa.",
          );
        }
        try {
          for (const field of allProductFields) {
            const typed =
              field.type === "feature"
                ? `${values[field.type] || ""}\n${extra}`
                : values[field.type] || "";
            const plan = planClaimChanges(current.claims || [], field.type, parseLines(typed));
            for (const claim of plan.archive)
              await api.updateProductClaim(tenantID, saved.id, claim.id, { status: "archived" });
            for (const claim of plan.approve)
              await api.updateProductClaim(tenantID, saved.id, claim.id, {
                status: "approved",
                expected_text: claim.claim_text,
              });
            for (const text of plan.create) {
              const created = await api.createProductClaim(tenantID, saved.id, {
                claim_type: field.type,
                claim_text: text,
              });
              await api.updateProductClaim(tenantID, saved.id, created.id, {
                status: "approved",
                expected_text: created.claim_text,
              });
            }
          }
        } catch (error) {
          // Part of the lines may already be saved: take the stored state as the new starting point,
          // keep what the person typed, and let them press Lưu again to finish.
          const partial = await api.getProduct(tenantID, saved.id).catch(() => null);
          if (partial) baseline.current = partial.claims;
          throw error;
        }
        const fresh = await api.getProduct(tenantID, saved.id);
        baseline.current = fresh.claims;
        setValues(valuesFromClaims(fresh.claims));
        setExtra("");
        await onSaved(fresh);
      },
      "Đã lưu sản phẩm và thông tin cho KOL AI.",
    );
  }

  return (
    <div ref={frame} tabIndex={-1} className="products-editor" aria-label="Chi tiết sản phẩm">
      <Panel
        title={product ? `Sản phẩm: ${product.name}` : "Thêm sản phẩm mới"}
        icon={Package}
        action={
          <button type="button" className="products-link" onClick={onClose} disabled={locked}>
            Đóng
          </button>
        }
      >
        {messageNode}
        <p className="products-step">
          Điền càng đầy đủ và đúng sự thật, KOL AI càng giới thiệu sinh động. Mục nào chưa có thì bỏ
          trống. Mỗi dòng là một thông tin riêng.
        </p>

        <fieldset className="products-group" disabled={!canManage || locked}>
          <legend>Thông tin cơ bản</legend>
          <div className="form-grid">
            <label>
              Tên sản phẩm (bắt buộc)
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={255} />
            </label>
            <label>
              Giá bán (đồng, bắt buộc)
              <input
                inputMode="numeric"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Ví dụ: 189000"
              />
              {priceValue !== null && priceValue > 0 && (
                <small>{money.format(priceValue)} đồng</small>
              )}
            </label>
            <label>
              Thương hiệu
              <input value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={120} />
            </label>
            <label>
              Loại sản phẩm
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                maxLength={120}
                placeholder="Ví dụ: Áo thun, Giày thể thao"
              />
            </label>
            <label>
              Giới thiệu trong một câu
              <input
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                maxLength={500}
                placeholder="Ví dụ: Áo thun cotton mặc mát, dễ phối đồ"
              />
            </label>
            <label>
              Tồn kho
              <input inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value)} />
            </label>
          </div>
        </fieldset>

        {productFieldGroups.map((group) => (
          <fieldset className="products-group" key={group.title} disabled={!canManage || locked}>
            <legend>{group.title}</legend>
            {group.fields.map((field) => (
              <label className="products-field" key={field.type}>
                <strong>{field.label}</strong>
                <small>{field.hint}</small>
                <textarea
                  rows={3}
                  value={values[field.type] || ""}
                  onChange={(e) =>
                    setValues((current) => ({ ...current, [field.type]: e.target.value }))
                  }
                  placeholder={`Mỗi dòng một ý. Ví dụ:\n${field.example}`}
                />
              </label>
            ))}
          </fieldset>
        ))}

        <fieldset className="products-group" disabled={!canManage || locked}>
          <legend>Điều khác muốn KOL AI nói</legend>
          <label className="products-field">
            <strong>Thông tin khác (không bắt buộc)</strong>
            <small>
              Bất cứ điều gì chưa có ở các mục trên. Sau khi lưu, các dòng này nằm trong mục “Đặc
              điểm nổi bật”.
            </small>
            <textarea
              rows={3}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              placeholder="Mỗi dòng một ý"
            />
          </label>
        </fieldset>

        <fieldset className="products-group" disabled={!canManage || locked}>
          <legend>Xác nhận</legend>
          <p className="products-help" role="status">
            Độ đầy đủ: {progress.filled}/{progress.total} mục quan trọng đã có thông tin
            {progress.missing.length > 0
              ? `. Nên thêm: ${progress.missing.map((field) => field.label.toLowerCase()).join(", ")}.`
              : ". Rất tốt."}{" "}
            Thông tin càng đủ, kịch bản càng sinh động.
          </p>
          <label className="products-confirm">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span>
              Tôi xác nhận các thông tin trên là đúng sự thật. KOL AI sẽ dùng những điều này khi
              giới thiệu và trả lời. Không ghi cam kết về sức khỏe, thu nhập hay “rẻ nhất”.
            </span>
          </label>
        </fieldset>

        {formError && (
          <p className="products-notice danger" role="alert">
            {formError}
          </p>
        )}
        <details className="products-advanced">
          <summary>Tùy chọn nâng cao</summary>
          <div className="form-grid">
            <label>
              Trạng thái
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProductStatus)}
                disabled={!canManage}
              >
                <option value="active">Đang bán</option>
                <option value="out_of_stock">Hết hàng</option>
                <option value="draft">Nháp (AI chưa dùng)</option>
                <option value="archived">Lưu trữ (ẩn khỏi danh sách)</option>
              </select>
            </label>
            <label>
              Mã sản phẩm (không bắt buộc)
              <input
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                maxLength={128}
                disabled={!canManage}
              />
            </label>
          </div>
        </details>
        {canManage && (
          <div className="button-row">
            <ActionButton
              icon={ShieldCheck}
              label="Lưu sản phẩm và thông tin"
              busy={busy === "product"}
              disabled={locked}
              onClick={save}
            />
          </div>
        )}
      </Panel>
    </div>
  );
}
