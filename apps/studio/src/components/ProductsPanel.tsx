import { CircleCheck, Package, Plus, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { ApiError } from "../api/errors";
import { streamStatusLabel } from "../labels";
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
const money = new Intl.NumberFormat("vi-VN");
const maxPrice = 100_000_000_000;
const maxStock = 1_000_000;

type Scope = "picker" | "catalog" | "editor";
interface Notice {
  tone: "good" | "danger" | "warn";
  text: string;
  scope: Scope;
}
type Run = (key: string, action: () => Promise<void>, success?: string) => Promise<void>;
type SessionOption = Pick<StreamSession, "id" | "title" | "status">;

function toInt(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  return Number(value.trim());
}
const usable = (product: Product) =>
  product.status === "active" || product.status === "out_of_stock";
const snippet = (text: string) => (text.length > 40 ? `${text.slice(0, 40)}…` : text);

// A message stays next to the thing the person just did (and follows them while they scroll).
function Message({ notice, scope }: { notice: Notice | null; scope: Scope }) {
  if (!notice || notice.scope !== scope) return null;
  return (
    <p
      className={`products-notice sticky ${notice.tone}`}
      role={notice.tone === "danger" ? "alert" : "status"}
    >
      {notice.text}
    </p>
  );
}

export function ProductsPanel({
  tenantID,
  sessions,
  selectedSessionID,
  onSelectSession,
  canManage,
}: {
  tenantID: string;
  sessions: SessionOption[];
  selectedSessionID: string;
  onSelectSession: (id: string) => void;
  canManage: boolean;
}) {
  const session = sessions.find((item) => item.id === selectedSessionID);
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
  const sessionIDRef = useRef(sessionID);
  sessionIDRef.current = sessionID;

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
    // The answer must be for the session that is selected now, and the newest request for it.
    if (seq === sessionSeq.current && sessionIDRef.current === sessionID) {
      setSaved(current);
      setPicked(current.product_ids);
    }
  }, [tenantID, sessionID]);

  useEffect(() => {
    let live = true;
    // A different session starts from nothing, so the previous selection, lock and message never show for it.
    setSaved(null);
    setPicked([]);
    setNotice(null);
    void (async () => {
      try {
        await loadProducts();
        if (!live) return;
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
    const scope: Scope = key === "session" ? "picker" : key === "open" ? "catalog" : "editor";
    busyRef.current = key;
    setBusy(key);
    setNotice(null);
    try {
      await action();
      if (success) setNotice({ tone: "good", text: success, scope });
    } catch (error) {
      setNotice({
        tone: "danger",
        text: error instanceof Error ? error.message : "Chưa thực hiện được. Hãy thử lại.",
        scope,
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
  // Choosing is possible only once the products of THIS session are loaded: before that, a checkbox
  // would edit a selection that belongs to the previously selected session.
  const ready = Boolean(sessionID) && saved?.session_id === sessionID;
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

  function switchSession(id: string) {
    if (
      changed &&
      !window.confirm("Bạn chưa lưu lựa chọn sản phẩm. Đổi phiên sẽ bỏ lựa chọn này. Tiếp tục?")
    )
      return;
    onSelectSession(id);
  }

  return (
    <div className="products-layout">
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

      <Panel title="Chọn sản phẩm cho phiên livestream" icon={CircleCheck}>
        <Message notice={notice} scope="picker" />
        {sessions.length === 0 ? (
          <p className="products-help">Chưa có phiên livestream nào để chọn sản phẩm.</p>
        ) : (
          <>
            <label className="products-session-picker">
              Phiên cần chọn sản phẩm
              <select
                value={selectedSessionID}
                disabled={locked}
                onChange={(event) => switchSession(event.target.value)}
              >
                {sessions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} · {streamStatusLabel(item.status)}
                  </option>
                ))}
              </select>
            </label>
            <p className="products-help">
              Tích các sản phẩm KOL AI sẽ giới thiệu trong phiên này rồi bấm lưu. Hãy chọn{" "}
              <strong>trước khi bắt đầu chuẩn bị nội dung</strong>; sau đó danh sách của phiên được
              giữ nguyên để nội dung đã duyệt luôn khớp.
            </p>
          </>
        )}
        {sessionLocked && (
          <p className="products-notice warn" role="status">
            Phiên này không còn cho phép đổi sản phẩm.
          </p>
        )}
        {unusablePicked.length > 0 && (
          <p className="products-notice warn" role="status">
            {unusablePicked.map((product) => product.name).join(", ")}: đã lưu trữ hoặc ở trạng thái
            nháp nên AI không dùng. Hãy bỏ chọn rồi lưu.
          </p>
        )}
        {session && !ready && !loadError && (
          <p className="products-help">Đang tải sản phẩm của phiên…</p>
        )}
        {session && products && pickable.length === 0 && (
          <p className="products-help">Chưa có sản phẩm nào. Thêm sản phẩm ở khung bên dưới.</p>
        )}
        {session && (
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
                        !canManage ||
                        !ready ||
                        sessionLocked ||
                        locked ||
                        (!usable(product) && !isPicked)
                      }
                      onChange={() => togglePick(product.id)}
                    />
                    <span>
                      <strong>{product.name}</strong>
                      <small>
                        {money.format(product.price_vnd)} đ ·{" "}
                        {usable(product)
                          ? `${product.approved_claims} điều đã duyệt`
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
        )}
        {session && canManage && (
          <div className="button-row">
            <ActionButton
              icon={ShieldCheck}
              label={`Lưu lựa chọn (${picked.length} sản phẩm)`}
              busy={busy === "session"}
              disabled={!ready || !changed || sessionLocked || locked}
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
              onClick={() => {
                setNotice(null);
                setEditing("new");
              }}
            />
          ) : undefined
        }
      >
        <Message notice={notice} scope="catalog" />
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
                  <th scope="col">KOL AI được nói</th>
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
          notice={notice}
          run={run}
          onSaved={async (product) => {
            setEditing(product);
            await refreshProducts();
          }}
          onClaimsChanged={refreshProducts}
          onClose={() => {
            setNotice(null);
            setEditing(null);
          }}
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
  notice,
  run,
  onSaved,
  onClaimsChanged,
  onClose,
}: {
  tenantID: string;
  product: Product | null;
  canManage: boolean;
  busy: string;
  notice: Notice | null;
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
  const frame = useRef<HTMLDivElement>(null);

  // The editor opens below the list, out of sight. Bring it into view and move keyboard focus into it,
  // so the person is never left looking at the list wondering where the form went.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    frame.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    frame.current?.focus({ preventScroll: true });
  }, []);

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
      product
        ? "Đã lưu sản phẩm."
        : "Đã lưu sản phẩm. Bây giờ hãy thêm những điều KOL AI được nói về sản phẩm này.",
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
        <Message notice={notice} scope="editor" />
        {!product && (
          <p className="products-step">
            Bước 1: nhập thông tin rồi bấm Lưu sản phẩm. Bước 2: thêm những điều KOL AI được nói về
            sản phẩm (hiện ra sau khi lưu).
          </p>
        )}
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
              label="Lưu sản phẩm"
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
        ) : null}
      </Panel>
    </div>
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
      <h3 id="claims-title">KOL AI được nói gì về &ldquo;{product.name}&rdquo;</h3>
      <p className="products-help">
        Mỗi dòng là một điều KOL AI có thể nói khi giới thiệu <strong>sản phẩm này</strong>, nên
        không cần ghi tên sản phẩm. KOL AI chỉ nói những dòng đã được <strong>Duyệt</strong>.
      </p>
      {claims.length === 0 && (
        <p className="products-help">Chưa có dòng nào. Thêm dòng đầu tiên ở bên dưới.</p>
      )}
      <ul className="products-claim-list">
        {claims.map((claim) => (
          <li key={claim.id}>
            <div className="products-claim-head">
              <StatusPill label={claimStatusLabels[claim.status]} tone={claimTones[claim.status]} />
            </div>
            {editingID === claim.id ? (
              <>
                <textarea
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  rows={3}
                  maxLength={500}
                  aria-label="Nội dung"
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
                        "Đã lưu. Dòng này quay lại trạng thái chờ duyệt.",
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
                        "Đã duyệt. KOL AI có thể nói điều này.",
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
                        "KOL AI sẽ không nói điều này nữa.",
                      )
                    }
                  />
                )}
                <button
                  type="button"
                  className="products-link"
                  disabled={locked}
                  aria-label={`Sửa: ${snippet(claim.claim_text)}`}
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
                  aria-label={`Xóa: ${snippet(claim.claim_text)}`}
                  onClick={() => void update(claim, { status: "archived" }, "Đã xóa dòng này.")}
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
            Thêm một điều KOL AI được nói (5 đến 500 ký tự)
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Ví dụ: Có size S, M, L. Đổi size trong 7 ngày."
            />
          </label>
          <small className="products-help">
            Chỉ ghi sự thật về sản phẩm. Không cam kết về sức khỏe, thu nhập hay &ldquo;rẻ
            nhất&rdquo;.
          </small>
          <div className="button-row">
            <ActionButton
              icon={Plus}
              label="Thêm dòng này"
              busy={busy === "claim-new"}
              disabled={locked || text.trim().length < 5}
              onClick={() =>
                void run(
                  "claim-new",
                  async () => {
                    const created = await api.createProductClaim(tenantID, product.id, {
                      claim_type: "feature",
                      claim_text: text.trim(),
                    });
                    setClaims((current) => [...current, created]);
                    // Keep anything typed after the request started.
                    if (textRef.current.trim() === created.claim_text) setText("");
                    await onChanged();
                  },
                  "Đã thêm. Hãy đọc lại và bấm Duyệt để KOL AI được nói điều này.",
                )
              }
            />
          </div>
        </div>
      )}
    </section>
  );
}
