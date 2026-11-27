import { CircleCheck, Package, Plus, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { streamStatusLabel } from "../labels";
import type { Product, ProductStatus, SessionProducts, StreamSession } from "../types";
import { ActionButton, Panel, StatusPill } from "./common";
import { usePaged } from "./common/Pager";
import { ProductGuidedEditor } from "./products/ProductGuidedEditor";

const statusLabels: Record<ProductStatus, string> = {
  active: "Đang bán",
  out_of_stock: "Hết hàng",
  draft: "Nháp",
  archived: "Đã lưu trữ",
};
const money = new Intl.NumberFormat("vi-VN");

type Scope = "picker" | "catalog" | "editor";
interface Notice {
  tone: "good" | "danger" | "warn";
  text: string;
  scope: Scope;
}
type Run = (key: string, action: () => Promise<void>, success?: string) => Promise<void>;
type SessionOption = Pick<StreamSession, "id" | "title" | "status">;

const usable = (product: Product) =>
  product.status === "active" || product.status === "out_of_stock";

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
  startWithNewProduct = false,
  onBackToSession,
}: {
  tenantID: string;
  sessions: SessionOption[];
  selectedSessionID: string;
  onSelectSession: (id: string) => void;
  canManage: boolean;
  // Came from a session's "add your first product": open the add-product form straight away.
  startWithNewProduct?: boolean;
  // Came from a session: a way back to it (the session itself is kept by Studio).
  onBackToSession?: () => void;
}) {
  const session = sessions.find((item) => item.id === selectedSessionID);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [saved, setSaved] = useState<SessionProducts | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [highlightID, setHighlightID] = useState<string | null>(null);
  const catalogRef = useRef<HTMLDivElement>(null);
  const finishedRef = useRef(false);
  // The product the seller has just added: it is ticked for the session on its own (see onFinished).
  const createdRef = useRef<string | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);

  useEffect(() => {
    if (!highlightID) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    catalogRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    catalogRef.current?.focus({ preventScroll: true });
    const timeout = window.setTimeout(() => setHighlightID(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [highlightID]);
  // Saving a new product swaps "new" for the saved product; the editor must not remount then, or the
  // pasted text and typed lines would be lost.
  const editorKey = useRef("");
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

  // From a session's "add your first product" the form is already open, so nothing has to be found.
  useEffect(() => {
    if (!startWithNewProduct || !canManage) return;
    editorKey.current = `new-${Date.now()}`;
    setEditing("new");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run: Run = async (key, action, success) => {
    if (busyRef.current) return;
    const scope: Scope = key === "session" ? "picker" : key === "open" ? "catalog" : "editor";
    busyRef.current = key;
    setBusy(key);
    setNotice(null);
    try {
      await action();
      if (success)
        setNotice({ tone: "good", text: success, scope: finishedRef.current ? "catalog" : scope });
      finishedRef.current = false;
    } catch (error) {
      finishedRef.current = false;
      setNotice({
        tone: "danger",
        text: error instanceof Error ? error.message : "Chưa thực hiện được. Hãy thử lại.",
        scope,
      });
    } finally {
      finishedRef.current = false;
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
  // Selections on other pages stay in `picked`; paging only limits what is drawn.
  const pickPaged = usePaged(pickable, 20, `${tenantID}|${sessionID}`);
  const listPaged = usePaged(
    listed,
    20,
    `${tenantID}|${showArchived}`,
    listed.findIndex((product) => product.id === highlightID),
  );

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

  function goBack() {
    if (
      changed &&
      !window.confirm("Bạn chưa lưu lựa chọn sản phẩm. Quay lại sẽ bỏ phần vừa chọn. Tiếp tục?")
    )
      return;
    onBackToSession?.();
  }
  async function saveAndGoBack() {
    if (!session) return;
    let done = false;
    await run(
      "session",
      async () => {
        const result = await api.setSessionProducts(tenantID, session.id, picked);
        setSaved(result);
        setPicked(result.product_ids);
        done = true;
      },
      "Đã lưu sản phẩm cho phiên.",
    );
    if (done) onBackToSession?.();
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

      {onBackToSession && session && (
        <div className="products-return" role="group" aria-label="Quay lại phiên">
          <small>Phiên: {session.title}</small>
          {changed && picked.length > 0 && !sessionLocked && !locked ? (
            <>
              <button
                type="button"
                className="studio-primary-button"
                onClick={() => void saveAndGoBack()}
              >
                Lưu lựa chọn và quay lại phiên
              </button>
              <button type="button" className="products-link" onClick={goBack}>
                Quay lại phiên (không lưu lựa chọn)
              </button>
            </>
          ) : (
            <button
              type="button"
              className={
                saved && saved.product_ids.length > 0
                  ? "studio-primary-button"
                  : "studio-secondary-button"
              }
              disabled={locked}
              onClick={goBack}
            >
              Quay lại phiên
            </button>
          )}
        </div>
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
              Tích các sản phẩm người dẫn AI sẽ giới thiệu trong phiên này rồi bấm lưu. Hãy chọn{" "}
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
            {pickPaged.rows.map((product) => {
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
        {session && pickPaged.pager}
        {justAdded && changed && picked.includes(justAdded) && byID.get(justAdded) && (
          <p className="products-notice good products-preselected" role="status">
            Đã chọn sẵn “{byID.get(justAdded)?.name}” cho phiên này. Bấm “Lưu lựa chọn” để xác nhận.
          </p>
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

      <div ref={catalogRef} tabIndex={-1} className="products-catalog-anchor">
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
                  editorKey.current = `new-${Date.now()}`;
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
              <span>Thêm sản phẩm đầu tiên để người dẫn AI có gì để giới thiệu.</span>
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
                    <th scope="col">Người dẫn AI được nói</th>
                    <th scope="col">
                      <span className="sr-only">Thao tác</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {listPaged.rows.map((product) => (
                    <tr
                      key={product.id}
                      className={product.id === highlightID ? "is-just-saved" : undefined}
                    >
                      <th scope="row">{product.name}</th>
                      <td data-label="Giá">{money.format(product.price_vnd)} đ</td>
                      <td data-label="Tồn kho">{product.stock}</td>
                      <td data-label="Trạng thái">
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
                      <td data-label="Người dẫn AI được nói">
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
                              if (seq === openSeq.current) {
                                editorKey.current = full.id;
                                setEditing(full);
                              }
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
          {listPaged.pager}
        </Panel>
      </div>

      {editing && (
        <ProductGuidedEditor
          key={editorKey.current}
          tenantID={tenantID}
          product={editing === "new" ? null : editing}
          canManage={canManage}
          busy={busy}
          messageNode={<Message notice={notice} scope="editor" />}
          run={run}
          onSaved={async (product) => {
            if (editing === "new") createdRef.current = product.id;
            setEditing(product);
            await refreshProducts();
          }}
          onFinished={(product) => {
            // A beginner who has just added a product wants it in this session: tick it for them, say
            // so next to the save button, and still wait for them to press it.
            if (
              createdRef.current === product.id &&
              canManage &&
              ready &&
              !sessionLocked &&
              usable(product)
            ) {
              setPicked((current) =>
                current.includes(product.id) ? current : [...current, product.id],
              );
              setJustAdded(product.id);
            }
            createdRef.current = null;
            setEditing(null);
            setHighlightID(product.id);
            finishedRef.current = true;
          }}
          onClose={() => {
            setNotice(null);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
