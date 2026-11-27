import { Package, ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "../../api";
import {
  allProductFields,
  brandPronunciationInput,
  completeness,
  hasPromoDate,
  needsPromoDate,
  normalizeBrandPronunciation,
  parseLines,
  parseStockInput,
  parseVndInput,
  planClaimChanges,
  productFieldGroups,
  PROMO_DATE_HINT,
  promotionDateProblem,
  pronunciationRejection,
  softWarnings,
  valuesFromClaims,
  validateFields,
} from "../../features/products/productFields";
import {
  claimTextRejection,
  createAndApproveClaim,
  mergeCommitted,
  productIntakeFlag,
  withRiskConfirmation,
} from "../../features/product-intake/adapter";
import type { Product, ProductStatus } from "../../types";
import { ActionButton, Panel } from "../common";
import { ProductIntakePanel } from "./ProductIntakePanel";

const intakeOn = productIntakeFlag();

const maxPrice = 100_000_000_000;
const maxStock = 1_000_000;
const money = new Intl.NumberFormat("vi-VN");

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
  onFinished,
  onClose,
}: {
  tenantID: string;
  product: Product | null;
  canManage: boolean;
  busy: string;
  messageNode: ReactNode;
  run: Run;
  onSaved: (product: Product) => Promise<void>;
  onFinished?: (product: Product) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(product?.name || "");
  const [shortDescription, setShortDescription] = useState(product?.short_description || "");
  const [price, setPrice] = useState(product ? String(product.price_vnd) : "");
  const [stock, setStock] = useState(product?.stock == null ? "" : String(product.stock));
  const [stockEdited, setStockEdited] = useState(false);
  const [status, setStatus] = useState<ProductStatus>(product?.status || "active");
  const [sku, setSku] = useState(product?.sku || "");
  const [brand, setBrand] = useState(product?.brand || "");
  const [brandPronunciation, setBrandPronunciation] = useState(product?.brand_pronunciation || "");
  const hasBrand = brand.trim() !== "";
  const [pronunciationError, setPronunciationError] = useState("");
  const [category, setCategory] = useState(product?.category || "");
  const [values, setValues] = useState<Record<string, string>>(() =>
    valuesFromClaims(product?.claims),
  );
  const [extra, setExtra] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  // Ids of the statements this form has shown or written. Only these may be archived on save, so
  // a statement added by someone else in the meantime is kept (and shows up after the save).
  const shown = useRef(
    new Map((product?.claims || []).map((claim) => [claim.id, claim.claim_text] as const)),
  );
  const approvedPromotions = useRef(
    (product?.claims || [])
      .filter((claim) => claim.status === "approved" && claim.claim_type === "promotion")
      .map((claim) => claim.claim_text),
  );
  // A product created by an earlier, half-finished save: a retry continues on it, never creates twin.
  const createdID = useRef("");
  // The pronunciation stored on the server as of the last successful product write: decides whether
  // a save sends it, sends "" to clear it, or leaves it out (see brandPronunciationInput).
  const persistedPronunciation = useRef(product?.brand_pronunciation || "");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  // Đóng and Lưu stay locked while the intake panel extracts or commits, so a late answer can never reopen a closed editor.
  const [intakeBusy, setIntakeBusy] = useState(false);
  const locked = busy !== "" || intakeBusy;
  const frame = useRef<HTMLDivElement>(null);
  const progress = useMemo(() => completeness(values, extra), [values, extra]);
  // The long optional descriptions wait behind one disclosure. It starts open for a product that
  // already has information, opens by itself when something typed or committed is in it or one of its
  // fields has an error, and keeps what was typed when the person closes it.
  const [moreOpen, setMoreOpen] = useState(() =>
    Object.values(valuesFromClaims(product?.claims)).some((value) => value.trim() !== ""),
  );
  const warnings = useMemo(() => softWarnings(values, extra, name), [values, extra, name]);
  const priceValue = parseVndInput(price);

  // The editor opens below the list, out of sight. Bring it into view and move keyboard focus into it.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    frame.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    frame.current?.focus({ preventScroll: true });
  }, []);

  const intakeProductID = product?.id || createdID.current;
  // Every typed line is (or becomes) a claim; this is the room already taken out of the 40.
  const typedClaims = allProductFields.reduce(
    (n, f) =>
      n +
      parseLines(f.type === "feature" ? `${values[f.type] || ""}\n${extra}` : values[f.type] || "")
        .length,
    0,
  );

  // Something typed or committed (the intake) joins the optional fields, or a field of them has an
  // error: show them. Closing the disclosure by hand afterwards is respected.
  const hasTyped = typedClaims > 0;
  const hasFieldError = Object.values(fieldErrors).some(Boolean);
  useEffect(() => {
    if (hasTyped || hasFieldError) setMoreOpen(true);
  }, [hasTyped, hasFieldError]);

  // Claims the intake just approved on the server join the typed lines (never replace them) and the
  // `shown` map, so the next save keeps them instead of archiving them.
  async function intakeCommitted(created: Array<{ id: string; type: string; text: string }>) {
    setValues((current) => mergeCommitted(current, created));
    for (const c of created) {
      shown.current.set(c.id, c.text);
      if (c.type === "promotion") approvedPromotions.current.push(c.text);
    }
    if (!intakeProductID) return;
    try {
      await onSaved(await api.getProduct(tenantID, intakeProductID));
    } catch {
      // The claims are saved; only the list refresh failed. It refreshes on the next save.
    }
  }

  // Checks the basics (name, price, stock, brand reading) and builds the product write. Used by the
  // full save and by the draft save that opens the intake before anything else was filled in.
  function basicsInput() {
    // Stock is optional: left empty, it is not sent at all.
    const stockValue = !stockEdited || stock.trim() === "" ? undefined : parseStockInput(stock);
    if (name.trim().length < 2) return void setFormError("Tên sản phẩm cần ít nhất 2 ký tự.");
    if (priceValue === null || priceValue > maxPrice)
      return void setFormError("Giá bán là số nguyên không âm, tối đa 100 tỷ đồng.");
    if (stockValue === null || (stockValue ?? 0) > maxStock)
      return void setFormError("Tồn kho là số nguyên không âm, tối đa 1.000.000.");
    // The pronunciation field is hidden while the brand is empty, so it is cleared with the brand.
    const spoken = normalizeBrandPronunciation(brand.trim(), hasBrand ? brandPronunciation : "");
    setPronunciationError(spoken.error);
    if (spoken.error) return void setFormError(spoken.error);
    setFormError("");
    return {
      name: name.trim(),
      sku: sku.trim(),
      short_description: shortDescription.trim(),
      brand: brand.trim(),
      ...brandPronunciationInput(spoken.value, persistedPronunciation.current),
      category: category.trim(),
      price_vnd: priceValue,
      ...(stockValue === undefined ? {} : { stock: stockValue }),
      status,
    };
  }

  async function writeProduct(input: NonNullable<ReturnType<typeof basicsInput>>) {
    const existingID = product?.id || createdID.current;
    try {
      const saved = existingID
        ? await api.updateProduct(tenantID, existingID, input)
        : await api.createProduct(tenantID, input);
      createdID.current = saved.id;
      persistedPronunciation.current = saved.brand_pronunciation || "";
      return saved;
    } catch (error) {
      setPronunciationError(pronunciationRejection(error, input.brand_pronunciation));
      throw error;
    }
  }

  // The intake needs a product to attach to: opening it first saves a minimal draft (name and price).
  async function ensureProduct(): Promise<string> {
    if (intakeProductID) return intakeProductID;
    const input = basicsInput();
    if (!input) return "";
    await run(
      "product",
      async () => {
        const saved = await writeProduct(input);
        await onSaved(await api.getProduct(tenantID, saved.id));
      },
      "Đã lưu bản nháp với tên và giá. Dán mô tả để tách thông tin tiếp.",
    );
    return createdID.current;
  }

  function save() {
    const input = basicsInput();
    if (!input) return;
    setFieldErrors({});
    const problem = validateFields(values, extra);
    if (problem) return setFormError(problem);
    const missingDate = promotionDateProblem(values, approvedPromotions.current);
    if (missingDate) {
      setFormError("");
      return setFieldErrors({ promotion: missingDate });
    }
    // Only typed information needs the owner's confirmation; name and price alone save without it.
    if (typedClaims > 0 && !confirmed)
      return setFormError("Hãy tick xác nhận thông tin trên là đúng sự thật trước khi lưu.");
    void run(
      "product",
      async () => {
        const saved = await writeProduct(input);
        const current = await api.getProduct(tenantID, saved.id);
        const plans = allProductFields.map((field) => {
          const typed =
            field.type === "feature"
              ? `${values[field.type] || ""}\n${extra}`
              : values[field.type] || "";
          return {
            field,
            plan: planClaimChanges(
              current.claims || [],
              field.type,
              parseLines(typed),
              shown.current,
            ),
          };
        });
        for (const { field, plan } of plans) {
          const undatedDraft = plan.approve.some(
            (claim) =>
              needsPromoDate(claim.claim_type, claim.flags) && !hasPromoDate(claim.claim_text),
          );
          const undatedNew =
            needsPromoDate(field.type) && plan.create.some((text) => !hasPromoDate(text));
          if (undatedDraft || undatedNew) {
            setFieldErrors({ [field.type]: PROMO_DATE_HINT });
            throw new Error(PROMO_DATE_HINT);
          }
        }
        // Every removal goes first: the server refuses a line that contradicts a line still stored, and
        // the person may be fixing a contradiction by rewording one line and deleting the other.
        for (const { plan } of plans)
          for (const claim of plan.archive)
            await api.updateProductClaim(tenantID, saved.id, claim.id, { status: "archived" });
        // A risky line (409 CLAIM_RISK_CONFIRMATION_REQUIRED) is sent again with confirmed_risk once
        // the owner agrees to the server's message; a refused line shows its reason under its group.
        const risk = (ok: boolean) => (ok ? { confirmed_risk: true } : {});
        for (const { field, plan } of plans) {
          let claimText = "";
          try {
            for (const claim of plan.approve) {
              claimText = claim.claim_text;
              await withRiskConfirmation((ok) =>
                api.updateProductClaim(tenantID, saved.id, claim.id, {
                  status: "approved",
                  expected_text: claim.claim_text,
                  ...risk(ok),
                }),
              );
            }
            for (const text of plan.create) {
              claimText = text;
              await createAndApproveClaim(
                async (ok) => {
                  const created = await api.createProductClaim(tenantID, saved.id, {
                    claim_type: field.type,
                    claim_text: text,
                    ...risk(ok),
                  });
                  shown.current.set(created.id, created.claim_text);
                  return created;
                },
                (created, ok) =>
                  api.updateProductClaim(tenantID, saved.id, created.id, {
                    status: "approved",
                    expected_text: created.claim_text,
                    ...risk(ok),
                  }),
              );
            }
          } catch (error) {
            const refused = claimTextRejection(error);
            if (refused) {
              const fieldKey =
                field.type === "feature" &&
                !parseLines(values.feature || "").includes(claimText) &&
                parseLines(extra).includes(claimText)
                  ? "extra"
                  : field.type;
              setFieldErrors({ [fieldKey]: refused });
            }
            throw error;
          }
        }
        const fresh = await api.getProduct(tenantID, saved.id);
        shown.current = new Map(
          (fresh.claims || []).map((claim) => [claim.id, claim.claim_text] as const),
        );
        setValues(valuesFromClaims(fresh.claims));
        setExtra("");
        await onSaved(fresh);
        onFinished?.(fresh);
      },
      typedClaims > 0 ? "Đã lưu sản phẩm và thông tin cho người dẫn AI." : "Đã lưu sản phẩm.",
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
          Chỉ cần tên và giá là lưu được. Thông tin thêm giúp người dẫn AI giới thiệu sinh động hơn;
          mục nào chưa có thì bỏ trống.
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
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Ví dụ: 189000 hoặc 189k"
              />
              {priceValue !== null && <small>= {money.format(priceValue)} đồng</small>}
            </label>
            <label>
              Thương hiệu
              <input value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={120} />
            </label>
            {hasBrand && (
              <label>
                Cách đọc thương hiệu
                <input
                  value={brandPronunciation}
                  onChange={(e) => {
                    setBrandPronunciation(e.target.value);
                    setPronunciationError("");
                  }}
                  placeholder="Lai-ven-to"
                  aria-invalid={pronunciationError !== ""}
                />
                <small>Chỉ dùng chữ cái, dấu cách hoặc gạch nối</small>
                {pronunciationError && (
                  <small className="products-notice danger" role="alert">
                    {pronunciationError}
                  </small>
                )}
              </label>
            )}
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
              <input
                inputMode="numeric"
                value={stock}
                onChange={(e) => {
                  setStockEdited(true);
                  setStock(e.target.value);
                }}
                placeholder="Không bắt buộc"
              />
            </label>
          </div>
        </fieldset>

        {intakeOn && canManage && (
          <ProductIntakePanel
            tenantID={tenantID}
            productID={intakeProductID}
            existingClaims={typedClaims}
            disabled={locked}
            ensureProduct={ensureProduct}
            onCommitted={intakeCommitted}
            onBusyChange={setIntakeBusy}
          />
        )}

        <details
          className="products-optional"
          open={moreOpen}
          onToggle={(event) => setMoreOpen(event.currentTarget.open)}
        >
          <summary>
            <strong>Thêm thông tin cho người dẫn AI</strong>
            <small>
              Không bắt buộc. Đã có {progress.filled}/{progress.total} mục quan trọng; càng đủ và
              đúng sự thật, kịch bản càng sinh động.
            </small>
          </summary>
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
                    aria-invalid={Boolean(fieldErrors[field.type])}
                    onChange={(e) => {
                      setFieldErrors((current) => ({ ...current, [field.type]: "" }));
                      setValues((current) => ({ ...current, [field.type]: e.target.value }));
                    }}
                    placeholder={`Mỗi dòng một ý. Ví dụ:\n${field.example}`}
                  />
                  {fieldErrors[field.type] && (
                    <small className="products-notice danger" role="alert">
                      {fieldErrors[field.type]}
                    </small>
                  )}
                </label>
              ))}
            </fieldset>
          ))}

          <fieldset className="products-group" disabled={!canManage || locked}>
            <legend>Điều khác muốn người dẫn AI nói</legend>
            <label className="products-field">
              <strong>Thông tin khác (không bắt buộc)</strong>
              <small>
                Bất cứ điều gì chưa có ở các mục trên. Sau khi lưu, các dòng này nằm trong mục “Đặc
                điểm nổi bật”.
              </small>
              <textarea
                rows={3}
                value={extra}
                aria-invalid={Boolean(fieldErrors.extra)}
                onChange={(e) => {
                  setFieldErrors((current) => ({ ...current, extra: "" }));
                  setExtra(e.target.value);
                }}
                placeholder="Mỗi dòng một ý"
              />
              {fieldErrors.extra && (
                <small className="products-notice danger" role="alert">
                  {fieldErrors.extra}
                </small>
              )}
            </label>
          </fieldset>
        </details>

        <fieldset className="products-group" disabled={!canManage || locked}>
          <legend>Xác nhận</legend>
          <p className="products-help" role="status">
            Độ đầy đủ: {progress.filled}/{progress.total} mục quan trọng đã có thông tin
            {progress.missing.length > 0
              ? `. Nên thêm: ${progress.missing.map((field) => field.label.toLowerCase()).join(", ")}.`
              : ". Rất tốt."}{" "}
            Thông tin càng đủ, kịch bản càng sinh động.
          </p>
          {typedClaims > 0 && (
            <label className="products-confirm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              <span>
                Tôi xác nhận các thông tin trên là đúng sự thật. Người dẫn AI sẽ dùng những điều này
                khi giới thiệu và trả lời. Không ghi cam kết về sức khỏe, thu nhập hay “rẻ nhất”.
              </span>
            </label>
          )}
        </fieldset>

        {warnings.length > 0 && (
          <div className="products-notice warn" role="status">
            <strong>Nên xem lại (vẫn lưu được):</strong>
            <ul>
              {warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        )}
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
                disabled={!canManage || locked}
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
                disabled={!canManage || locked}
              />
            </label>
          </div>
        </details>
        {canManage && (
          <div className="button-row">
            <ActionButton
              icon={ShieldCheck}
              label={typedClaims > 0 ? "Lưu sản phẩm và thông tin" : "Lưu sản phẩm"}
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
