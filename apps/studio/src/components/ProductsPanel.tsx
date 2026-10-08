import { CircleCheck, Package, Plus, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import type {
  Product,
  ProductClaim,
  ProductStatus,
  SessionProducts,
  StreamSession,
} from "../types";
import { ActionButton, Panel, StatusPill } from "./common";

const statusLabels: Record<ProductStatus, string> = {
  active: "Đang bán",
  out_of_stock: "Hết hàng",
  draft: "Nháp",
  archived: "Đã lưu trữ",
};
const claimStatusLabels: Record<ProductClaim["status"], string> = {
  draft: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Không dùng",
  archived: "Đã xóa",
};
const claimTones: Record<ProductClaim["status"], "good" | "warn" | "danger" | "info"> = {
  draft: "warn",
  approved: "good",
  rejected: "danger",
  archived: "info",
};
const claimTypes: Array<[string, string]> = [
  ["feature", "Đặc điểm"],
  ["benefit", "Lợi ích"],
  ["usage", "Cách dùng"],
  ["warranty", "Bảo hành"],
  ["shipping", "Giao hàng và đổi trả"],
  ["promotion", "Khuyến mãi"],
  ["faq", "Hỏi đáp"],
];
const money = new Intl.NumberFormat("vi-VN");

interface Notice {
  tone: "good" | "danger";
  text: string;
}

function toInt(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  return Number(value.trim());
}

export function ProductsPanel({
  tenantID,
  session,
  canManage,
}: {
  tenantID: string;
  session: Pick<StreamSession, "id" | "title" | "status"> | undefined;
  canManage: boolean;
}) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [saved, setSaved] = useState<SessionProducts | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loadError, setLoadError] = useState("");
  const sessionID = session?.id;

  const load = useCallback(async () => {
    try {
      const list = await api.listProducts(tenantID);
      setProducts(list);
      if (sessionID) {
        const current = await api.getSessionProducts(tenantID, sessionID);
        setSaved(current);
        setPicked(current.product_ids);
      }
      setLoadError("");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Không tải được danh sách sản phẩm.");
    }
  }, [tenantID, sessionID]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(key: string, action: () => Promise<void>, success?: string) {
    setBusy(key);
    setNotice(null);
    try {
      await action();
      if (success) setNotice({ tone: "good", text: success });
    } catch (error) {
      setNotice({
        tone: "danger",
        text: error instanceof Error ? error.message : "Chưa thực hiện được. Hãy thử lại.",
      });
    } finally {
      setBusy("");
    }
  }

  const changed =
    saved !== null &&
    (picked.length !== saved.product_ids.length ||
      picked.some((id, i) => id !== saved.product_ids[i]));

  function togglePick(id: string) {
    setPicked((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );
  }

  return (
    <div className="products-layout">
      {notice && (
        <p
          className={`products-notice ${notice.tone}`}
          role={notice.tone === "danger" ? "alert" : "status"}
        >
          {notice.text}
        </p>
      )}
      {loadError && (
        <p className="products-notice danger" role="alert">
          {loadError}
        </p>
      )}

      {session && (
        <Panel title="Sản phẩm cho phiên đang chọn" icon={CircleCheck}>
          <p className="products-help">
            Phiên: <strong>{session.title}</strong>. Chọn các sản phẩm KOL AI sẽ giới thiệu, rồi
            lưu. Hãy chọn <strong>trước khi bắt đầu chuẩn bị nội dung</strong>; sau đó danh sách sản
            phẩm của phiên được giữ nguyên để nội dung đã duyệt luôn khớp.
          </p>
          {saved?.locked && (
            <p className="products-notice warn" role="status">
              Phiên này đã sẵn sàng hoặc đã phát nên không đổi được sản phẩm.
            </p>
          )}
          {products && products.length === 0 && (
            <p className="products-help">Chưa có sản phẩm nào. Thêm sản phẩm ở khung bên dưới.</p>
          )}
          <ul className="products-pick" aria-label="Chọn sản phẩm cho phiên">
            {(products || [])
              .filter((product) => product.status !== "archived")
              .map((product) => {
                const usable = product.status === "active" || product.status === "out_of_stock";
                return (
                  <li key={product.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={picked.includes(product.id)}
                        disabled={!canManage || saved?.locked || !usable}
                        onChange={() => togglePick(product.id)}
                      />
                      <span>
                        <strong>{product.name}</strong>
                        <small>
                          {money.format(product.price_vnd)} đ ·{" "}
                          {usable
                            ? `${product.approved_claims} thông tin đã duyệt`
                            : "Đặt trạng thái Đang bán để chọn"}
                        </small>
                      </span>
                    </label>
                  </li>
                );
              })}
          </ul>
          {canManage && (
            <div className="button-row">
              <ActionButton
                icon={ShieldCheck}
                label={`Lưu lựa chọn (${picked.length} sản phẩm)`}
                busy={busy === "session"}
                disabled={!changed || saved?.locked}
                onClick={() =>
                  void run(
                    "session",
                    async () => {
                      const result = await api.setSessionProducts(tenantID, session.id, picked);
                      setSaved(result);
                      setPicked(result.product_ids);
                    },
                    "Đã lưu sản phẩm cho phiên.",
                  )
                }
              />
            </div>
          )}
        </Panel>
      )}

      <Panel
        title="Danh mục sản phẩm"
        icon={Package}
        action={
          canManage ? (
            <ActionButton
              icon={Plus}
              label="Thêm sản phẩm"
              compact
              onClick={() => setEditing("new")}
            />
          ) : undefined
        }
      >
        {!canManage && (
          <p className="products-help">
            Chỉ chủ sở hữu hoặc quản trị viên mới thêm và sửa được sản phẩm.
          </p>
        )}
        {products === null && !loadError && <p className="products-help">Đang tải sản phẩm…</p>}
        {products && products.length === 0 && (
          <div className="empty-state">
            <strong>Chưa có sản phẩm</strong>
            <span>Thêm sản phẩm đầu tiên để KOL AI có gì để giới thiệu.</span>
          </div>
        )}
        {products && products.length > 0 && (
          <div className="products-table-wrap">
            <table className="products-table">
              <thead>
                <tr>
                  <th scope="col">Sản phẩm</th>
                  <th scope="col">Giá</th>
                  <th scope="col">Tồn kho</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Thông tin cho AI</th>
                  <th scope="col">
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id}>
                    <th scope="row">{product.name}</th>
                    <td>{money.format(product.price_vnd)} đ</td>
                    <td>{product.stock}</td>
                    <td>
                      <StatusPill
                        label={statusLabels[product.status]}
                        tone={
                          product.status === "active"
                            ? "good"
                            : product.status === "archived"
                              ? "info"
                              : "warn"
                        }
                      />
                    </td>
                    <td>
                      {product.approved_claims} đã duyệt
                      {product.pending_claims > 0 ? `, ${product.pending_claims} chờ duyệt` : ""}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="products-link"
                        onClick={() =>
                          void run("open", async () =>
                            setEditing(await api.getProduct(tenantID, product.id)),
                          )
                        }
                      >
                        {canManage ? "Sửa" : "Xem"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {editing && (
        <ProductEditor
          key={editing === "new" ? "new" : editing.id}
          tenantID={tenantID}
          product={editing === "new" ? null : editing}
          canManage={canManage}
          busy={busy}
          run={run}
          onSaved={async (product) => {
            setEditing(product);
            await load();
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function ProductEditor({
  tenantID,
  product,
  canManage,
  busy,
  run,
  onSaved,
  onClose,
}: {
  tenantID: string;
  product: Product | null;
  canManage: boolean;
  busy: string;
  run: (key: string, action: () => Promise<void>, success?: string) => Promise<void>;
  onSaved: (product: Product) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(product?.name || "");
  const [shortDescription, setShortDescription] = useState(product?.short_description || "");
  const [price, setPrice] = useState(product ? String(product.price_vnd) : "");
  const [stock, setStock] = useState(product ? String(product.stock) : "0");
  const [status, setStatus] = useState<ProductStatus>(product?.status || "active");
  const [sku, setSku] = useState(product?.sku || "");
  const [formError, setFormError] = useState("");

  function save() {
    const priceValue = toInt(price);
    const stockValue = toInt(stock);
    if (name.trim().length < 2) return setFormError("Tên sản phẩm cần ít nhất 2 ký tự.");
    if (priceValue === null) return setFormError("Giá bán là số nguyên không âm, tính bằng đồng.");
    if (stockValue === null) return setFormError("Tồn kho là số nguyên không âm.");
    setFormError("");
    const input = {
      name: name.trim(),
      sku: sku.trim(),
      short_description: shortDescription.trim(),
      price_vnd: priceValue,
      stock: stockValue,
      status,
    };
    void run(
      "product",
      async () => {
        const saved = product
          ? await api.updateProduct(tenantID, product.id, input)
          : await api.createProduct(tenantID, input);
        const full = await api.getProduct(tenantID, saved.id);
        await onSaved(full);
      },
      product ? "Đã lưu sản phẩm." : "Đã thêm sản phẩm. Hãy thêm thông tin cho AI và duyệt chúng.",
    );
  }

  return (
    <Panel
      title={product ? `Sản phẩm: ${product.name}` : "Thêm sản phẩm"}
      icon={Package}
      action={
        <button type="button" className="products-link" onClick={onClose}>
          Đóng
        </button>
      }
    >
      <div className="form-grid">
        <label>
          Tên sản phẩm
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={255}
            disabled={!canManage}
          />
        </label>
        <label>
          Mô tả ngắn
          <input
            value={shortDescription}
            onChange={(e) => setShortDescription(e.target.value)}
            maxLength={500}
            disabled={!canManage}
          />
        </label>
        <label>
          Giá bán (đồng)
          <input
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            disabled={!canManage}
          />
        </label>
        <label>
          Tồn kho
          <input
            inputMode="numeric"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            disabled={!canManage}
          />
        </label>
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
            <option value="archived">Lưu trữ</option>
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
      {formError && (
        <p className="products-notice danger" role="alert">
          {formError}
        </p>
      )}
      {canManage && (
        <div className="button-row">
          <ActionButton
            icon={ShieldCheck}
            label={product ? "Lưu sản phẩm" : "Thêm sản phẩm"}
            busy={busy === "product"}
            onClick={save}
          />
        </div>
      )}
      {product ? (
        <ClaimsEditor
          tenantID={tenantID}
          product={product}
          canManage={canManage}
          busy={busy}
          run={run}
          onChanged={async () => onSaved(await api.getProduct(tenantID, product.id))}
        />
      ) : (
        <p className="products-help">
          Sau khi thêm sản phẩm, bạn sẽ thêm và duyệt thông tin cho KOL AI.
        </p>
      )}
    </Panel>
  );
}

function ClaimsEditor({
  tenantID,
  product,
  canManage,
  busy,
  run,
  onChanged,
}: {
  tenantID: string;
  product: Product;
  canManage: boolean;
  busy: string;
  run: (key: string, action: () => Promise<void>, success?: string) => Promise<void>;
  onChanged: () => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [type, setType] = useState("feature");
  const [editingID, setEditingID] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const claims = product.claims || [];

  const update = (
    claim: ProductClaim,
    body: Parameters<typeof api.updateProductClaim>[3],
    success: string,
  ) =>
    run(
      `claim-${claim.id}`,
      async () => {
        await api.updateProductClaim(tenantID, product.id, claim.id, body);
        setEditingID(null);
        await onChanged();
      },
      success,
    );

  return (
    <section className="products-claims" aria-labelledby="claims-title">
      <h3 id="claims-title">Thông tin KOL AI được phép nói</h3>
      <p className="products-help">
        KOL AI chỉ nói những thông tin có trạng thái <strong>Đã duyệt</strong>. Thông tin mới thêm
        hoặc vừa sửa sẽ ở trạng thái <strong>Chờ duyệt</strong> cho tới khi bạn đọc và duyệt. Chỉ
        ghi sự thật về sản phẩm; không cam kết về sức khỏe, thu nhập hay &ldquo;rẻ nhất&rdquo;.
      </p>
      {claims.length === 0 && (
        <p className="products-help">Chưa có thông tin nào. Thêm thông tin đầu tiên bên dưới.</p>
      )}
      <ul className="products-claim-list">
        {claims.map((claim) => (
          <li key={claim.id}>
            <div className="products-claim-head">
              <StatusPill label={claimStatusLabels[claim.status]} tone={claimTones[claim.status]} />
              <small>
                {claimTypes.find(([value]) => value === claim.claim_type)?.[1] || claim.claim_type}
              </small>
            </div>
            {editingID === claim.id ? (
              <>
                <textarea
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  rows={3}
                  maxLength={500}
                  aria-label="Nội dung thông tin"
                />
                <div className="button-row">
                  <ActionButton
                    icon={ShieldCheck}
                    label="Lưu nội dung (cần duyệt lại)"
                    compact
                    busy={busy === `claim-${claim.id}`}
                    onClick={() =>
                      void update(
                        claim,
                        { claim_text: draftText },
                        "Đã lưu. Thông tin quay lại trạng thái chờ duyệt.",
                      )
                    }
                  />
                  <button
                    type="button"
                    className="products-link"
                    onClick={() => setEditingID(null)}
                  >
                    Hủy
                  </button>
                </div>
              </>
            ) : (
              <p>{claim.claim_text}</p>
            )}
            {canManage && editingID !== claim.id && (
              <div className="button-row wrap">
                {claim.status !== "approved" && (
                  <ActionButton
                    icon={CircleCheck}
                    label="Duyệt"
                    compact
                    busy={busy === `claim-${claim.id}`}
                    onClick={() =>
                      void update(
                        claim,
                        { status: "approved", expected_text: claim.claim_text },
                        "Đã duyệt. KOL AI có thể dùng thông tin này.",
                      )
                    }
                  />
                )}
                {claim.status === "approved" && (
                  <ActionButton
                    icon={CircleCheck}
                    label="Ngừng dùng"
                    compact
                    variant="secondary"
                    busy={busy === `claim-${claim.id}`}
                    onClick={() =>
                      void update(
                        claim,
                        { status: "rejected" },
                        "KOL AI sẽ không dùng thông tin này nữa.",
                      )
                    }
                  />
                )}
                <button
                  type="button"
                  className="products-link"
                  onClick={() => {
                    setEditingID(claim.id);
                    setDraftText(claim.claim_text);
                  }}
                >
                  Sửa
                </button>
                <button
                  type="button"
                  className="products-link"
                  onClick={() => void update(claim, { status: "archived" }, "Đã xóa thông tin.")}
                >
                  Xóa
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {canManage && (
        <div className="products-claim-new">
          <label>
            Loại thông tin
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {claimTypes.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Nội dung (5 đến 500 ký tự)
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Ví dụ: Áo cotton, có size S, M, L. Đổi size trong 7 ngày."
            />
          </label>
          <div className="button-row">
            <ActionButton
              icon={Plus}
              label="Thêm thông tin"
              busy={busy === "claim-new"}
              disabled={text.trim().length < 5}
              onClick={() =>
                void run(
                  "claim-new",
                  async () => {
                    await api.createProductClaim(tenantID, product.id, {
                      claim_type: type,
                      claim_text: text.trim(),
                    });
                    setText("");
                    await onChanged();
                  },
                  "Đã thêm. Hãy đọc lại và bấm Duyệt để KOL AI được dùng.",
                )
              }
            />
          </div>
        </div>
      )}
    </section>
  );
}
