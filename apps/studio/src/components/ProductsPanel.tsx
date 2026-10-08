import { CircleCheck, Package, Plus, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { ApiError } from "../api/errors";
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
const maxPrice = 100_000_000_000;
const maxStock = 1_000_000;

interface Notice {
  tone: "good" | "danger" | "warn";
  text: string;
}
type Run = (key: string, action: () => Promise<void>, success?: string) => Promise<void>;

function toInt(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  return Number(value.trim());
}
const usable = (product: Product) =>
  product.status === "active" || product.status === "out_of_stock";
const snippet = (text: string) => (text.length > 40 ? `${text.slice(0, 40)}…` : text);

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
  const [showArchived, setShowArchived] = useState(false);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loadError, setLoadError] = useState("");
  // The catalog on screen may be older than the server after a refresh failed; say so, persistently.
  const [stale, setStale] = useState(false);
  // One action at a time: a second click while one is running does nothing, so a submit cannot be
  // doubled and a slow "open" cannot replace the editor of a product opened later.
  const busyRef = useRef("");
  const openSeq = useRef(0);
  const sessionID = session?.id;

  // Only the newest read of each kind may write state: a slower, older answer (a repeated effect, or a
  // previous session's response) must not overwrite what the person has done since.
  const productsSeq = useRef(0);
  const sessionSeq = useRef(0);
  const loadProducts = useCallback(async () => {
    const seq = ++productsSeq.current;
    const list = await api.listProducts(tenantID, true);
    if (seq === productsSeq.current) {
      setProducts(list);
      setStale(false);
    }
  }, [tenantID]);
  const loadSession = useCallback(async () => {
    if (!sessionID) return;
    const seq = ++sessionSeq.current;
    const current = await api.getSessionProducts(tenantID, sessionID);
    if (seq === sessionSeq.current) {
      setSaved(current);
      setPicked(current.product_ids);
    }
  }, [tenantID, sessionID]);

  useEffect(() => {
    let live = true;
    // A different session starts from nothing, so the previous selection and lock never show for it.
    setSaved(null);
    setPicked([]);
    void (async () => {
      try {
        await loadProducts();
        await loadSession();
        if (live) setLoadError("");
      } catch (error) {
        if (live)
          setLoadError(
            error instanceof Error ? error.message : "Không tải được danh sách sản phẩm.",
          );
      }
    })();
    return () => {
      live = false;
    };
  }, [loadProducts, loadSession]);

  const run: Run = async (key, action, success) => {
    if (busyRef.current) return;
    busyRef.current = key;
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
      busyRef.current = "";
      setBusy("");
    }
  };

  // Refreshing the catalog never touches the selection the person is still choosing.
  async function refreshProducts() {
    try {
      await loadProducts();
    } catch {
      setStale(true);
    }
  }

  const locked = busy !== "";
  const all = products || [];
  const byID = new Map(all.map((product) => [product.id, product]));
  const sessionLocked = Boolean(saved?.locked);
  // Products already chosen stay visible and can always be removed, even if archived since.
  const pickable = all.filter(
    (product) =>
      product.status !== "archived" ||
      picked.includes(product.id) ||
      saved?.product_ids.includes(product.id),
  );
  const unusablePicked = picked
    .map((id) => byID.get(id))
    .filter((product): product is Product => Boolean(product) && !usable(product as Product));
  const changed =
    saved !== null &&
    (picked.length !== saved.product_ids.length ||
      picked.some((id, index) => id !== saved.product_ids[index]));
  const listed = showArchived ? all : all.filter((product) => product.status !== "archived");

  function togglePick(id: string) {
    setPicked((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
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
      {stale && (
        <p className="products-notice warn" role="status">
          Đã lưu, nhưng chưa làm mới được danh sách nên số liệu bên dưới có thể cũ. Hãy tải lại
          trang.
        </p>
      )}

      {session && (
        <Panel title="Sản phẩm cho phiên đang chọn" icon={CircleCheck}>
          <p className="products-help">
            Phiên: <strong>{session.title}</strong>. Chọn các sản phẩm KOL AI sẽ giới thiệu, rồi
            lưu. Hãy chọn <strong>trước khi bắt đầu chuẩn bị nội dung</strong>; sau đó danh sách sản
            phẩm của phiên được giữ nguyên để nội dung đã duyệt luôn khớp.
          </p>
          {sessionLocked && (
            <p className="products-notice warn" role="status">
              Phiên này đã sẵn sàng hoặc đã phát nên không đổi được sản phẩm.
            </p>
          )}
          {unusablePicked.length > 0 && (
            <p className="products-notice warn" role="status">
              {unusablePicked.map((product) => product.name).join(", ")}: đã lưu trữ hoặc ở trạng
              thái nháp nên AI không dùng. Hãy bỏ chọn rồi lưu.
            </p>
          )}
          {products && pickable.length === 0 && (
            <p className="products-help">Chưa có sản phẩm nào. Thêm sản phẩm ở khung bên dưới.</p>
          )}
          <ul className="products-pick" aria-label="Chọn sản phẩm cho phiên">
            {pickable.map((product) => {
              const isPicked = picked.includes(product.id);
              return (
                <li key={product.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={isPicked}
                      disabled={
                        !canManage || sessionLocked || locked || (!usable(product) && !isPicked)
                      }
                      onChange={() => togglePick(product.id)}
                    />
                    <span>
                      <strong>{product.name}</strong>
                      <small>
                        {money.format(product.price_vnd)} đ ·{" "}
                        {usable(product)
                          ? `${product.approved_claims} thông tin đã duyệt`
                          : product.status === "archived"
                            ? "Đã lưu trữ"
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
                disabled={!changed || sessionLocked || locked}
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
              disabled={locked}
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
        {products && listed.length === 0 && (
          <div className="empty-state">
            <strong>Chưa có sản phẩm</strong>
            <span>Thêm sản phẩm đầu tiên để KOL AI có gì để giới thiệu.</span>
          </div>
        )}
        {products && all.some((product) => product.status === "archived") && (
          <label className="products-toggle">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(event) => setShowArchived(event.target.checked)}
            />
            Hiện cả sản phẩm đã lưu trữ
          </label>
        )}
        {listed.length > 0 && (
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
                {listed.map((product) => (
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
                        disabled={locked}
                        aria-label={`${canManage ? "Sửa" : "Xem"} sản phẩm ${product.name}`}
                        onClick={() => {
                          const seq = ++openSeq.current;
                          void run("open", async () => {
                            const full = await api.getProduct(tenantID, product.id);
                            if (seq === openSeq.current) setEditing(full);
                          });
                        }}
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
            await refreshProducts();
          }}
          onClaimsChanged={refreshProducts}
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
  onClaimsChanged,
  onClose,
}: {
  tenantID: string;
  product: Product | null;
  canManage: boolean;
  busy: string;
  run: Run;
  onSaved: (product: Product) => Promise<void>;
  onClaimsChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(product?.name || "");
  const [shortDescription, setShortDescription] = useState(product?.short_description || "");
  const [price, setPrice] = useState(product ? String(product.price_vnd) : "");
  const [stock, setStock] = useState(product ? String(product.stock) : "0");
  const [status, setStatus] = useState<ProductStatus>(product?.status || "active");
  const [sku, setSku] = useState(product?.sku || "");
  const [formError, setFormError] = useState("");
  const locked = busy !== "";

  function save() {
    const priceValue = toInt(price);
    const stockValue = toInt(stock);
    if (name.trim().length < 2) return setFormError("Tên sản phẩm cần ít nhất 2 ký tự.");
    if (priceValue === null || priceValue > maxPrice)
      return setFormError("Giá bán là số nguyên không âm, tối đa 100 tỷ đồng.");
    if (stockValue === null || stockValue > maxStock)
      return setFormError("Tồn kho là số nguyên không âm, tối đa 1.000.000.");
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
        await onSaved(await api.getProduct(tenantID, saved.id));
      },
      product ? "Đã lưu sản phẩm." : "Đã thêm sản phẩm. Hãy thêm thông tin cho AI và duyệt chúng.",
    );
  }

  return (
    <Panel
      title={product ? `Sản phẩm: ${product.name}` : "Thêm sản phẩm"}
      icon={Package}
      action={
        <button type="button" className="products-link" onClick={onClose} disabled={locked}>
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
            disabled={locked}
            onClick={save}
          />
        </div>
      )}
      {product ? (
        <ClaimsEditor
          key={product.id}
          tenantID={tenantID}
          product={product}
          canManage={canManage}
          busy={busy}
          run={run}
          onChanged={onClaimsChanged}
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
  run: Run;
  onChanged: () => Promise<void>;
}) {
  const [claims, setClaims] = useState<ProductClaim[]>(
    (product.claims || []).filter((claim) => claim.status !== "archived"),
  );
  const [text, setText] = useState("");
  const [type, setType] = useState("feature");
  const [editingID, setEditingID] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const draftRef = useRef("");
  draftRef.current = draftText;
  const textRef = useRef("");
  textRef.current = text;
  const locked = busy !== "";

  // When the product is loaded again (after a save, or opened afresh) the server's claims win over
  // anything kept locally, so a change made elsewhere shows up instead of an old "Đã duyệt".
  useEffect(() => {
    setClaims((product.claims || []).filter((claim) => claim.status !== "archived"));
  }, [product.claims]);

  // The screen shows what the server answered, not what it assumes: the response replaces the claim
  // at once, and the list refresh that follows can fail without leaving a wrong status on screen.
  const apply = (claim: ProductClaim) =>
    setClaims((current) =>
      claim.status === "archived"
        ? current.filter((item) => item.id !== claim.id)
        : current.map((item) => (item.id === claim.id ? claim : item)),
    );

  const update = (
    claim: ProductClaim,
    body: Parameters<typeof api.updateProductClaim>[3],
    success: string,
  ) =>
    run(
      `claim-${claim.id}`,
      async () => {
        try {
          apply(await api.updateProductClaim(tenantID, product.id, claim.id, body));
        } catch (error) {
          if (error instanceof ApiError && error.code === "PRODUCT_CLAIM_STALE") {
            // Someone changed the wording: show the current text so the next approval is an informed one.
            const fresh = await api.getProduct(tenantID, product.id).catch(() => null);
            if (fresh?.claims) setClaims(fresh.claims.filter((item) => item.status !== "archived"));
          }
          throw error;
        }
        // Close the editor only if it is still showing what was sent.
        if (body.claim_text !== undefined) {
          if (draftRef.current.trim() === body.claim_text) setEditingID(null);
        } else {
          setEditingID((current) => (current === claim.id ? null : current));
        }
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
                    disabled={locked || draftText.trim().length < 5}
                    onClick={() =>
                      void update(
                        claim,
                        { claim_text: draftText.trim() },
                        "Đã lưu. Thông tin quay lại trạng thái chờ duyệt.",
                      )
                    }
                  />
                  <button
                    type="button"
                    className="products-link"
                    disabled={locked}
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
                    disabled={locked}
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
                    disabled={locked}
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
                  disabled={locked}
                  aria-label={`Sửa thông tin: ${snippet(claim.claim_text)}`}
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
                  disabled={locked}
                  aria-label={`Xóa thông tin: ${snippet(claim.claim_text)}`}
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
              disabled={locked || text.trim().length < 5}
              onClick={() =>
                void run(
                  "claim-new",
                  async () => {
                    const created = await api.createProductClaim(tenantID, product.id, {
                      claim_type: type,
                      claim_text: text.trim(),
                    });
                    setClaims((current) => [...current, created]);
                    // Keep anything typed after the request started.
                    if (textRef.current.trim() === created.claim_text) setText("");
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
