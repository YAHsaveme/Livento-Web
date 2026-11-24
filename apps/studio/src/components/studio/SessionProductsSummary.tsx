import { ArrowDown, ArrowUp, Package } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../api";
import { SCRIPT_FIRST_FLOW } from "../../constants/scriptFirst";
import type { Product, StreamSession } from "../../types";
import { SessionOrderSettings } from "./SessionOrderSettings";

const money = new Intl.NumberFormat("vi-VN");
const usable = (product: Product) =>
  product.status === "active" || product.status === "out_of_stock";
// Above this many products the "add" chips get a search box, so a phone screen stays usable.
const FILTER_FROM = 8;

// Choose and order the products of THIS session without leaving Studio. The order chosen here is the
// order KOL AI presents them in. Once preparation starts the list is locked, so the approved script
// always matches it.
export function SessionProductsSummary({
  stream,
  canEdit,
  preparing,
  busy: editorBusy,
  onManage,
  onState,
}: {
  stream: Pick<StreamSession, "id" | "tenant_id">;
  canEdit: boolean;
  // Once preparation has started the list is locked, even if it was loaded before that.
  preparing: boolean;
  // The editor is saving or starting something: the list must not change under it.
  busy: boolean;
  // "add" opens the products tab with the add-product form already open.
  onManage: (intent?: "add") => void;
  // Tells the editor whether the saved list is what is on screen, so it can hold "Bắt đầu chuẩn bị".
  onState: (state: {
    unsaved: boolean;
    savedCount: number;
    loaded: boolean;
    failed: boolean;
    // Saved products that are on sale, and saved products the AI can use but knows nothing about.
    sellableCount: number;
    noInfoCount: number;
  }) => void;
}) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [saved, setSaved] = useState<string[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "good" | "danger"; text: string } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    let live = true;
    setState("loading");
    setMessage(null);
    void (async () => {
      try {
        const [list, chosen] = await Promise.all([
          api.listProducts(stream.tenant_id, true),
          api.getSessionProducts(stream.tenant_id, stream.id),
        ]);
        if (!live) return;
        setProducts(list);
        setSaved(chosen.product_ids);
        let restored: string[] | null = null;
        try {
          const raw = window.sessionStorage.getItem(`livento.studio.picks:${stream.id}`);
          const parsed: unknown = raw ? JSON.parse(raw) : null;
          if (
            Array.isArray(parsed) &&
            parsed.every((id) => typeof id === "string") &&
            !chosen.locked
          )
            restored = parsed as string[];
        } catch {
          restored = null;
        }
        setPicked(restored ?? chosen.product_ids);
        if (restored)
          setMessage({
            tone: "good",
            text: "Phần bạn đã chọn vẫn được giữ lại nhưng chưa lưu. Bấm “Lưu danh sách sản phẩm” để áp dụng.",
          });
        setLocked(Boolean(chosen.locked));
        setState("ready");
      } catch {
        if (live) setState("failed");
      }
    })();
    return () => {
      live = false;
    };
  }, [stream.id, stream.tenant_id, reloadTick]);

  const byID = new Map((products || []).map((product) => [product.id, product]));
  const changed =
    saved !== null &&
    (picked.length !== saved.length || picked.some((id, index) => id !== saved[index]));
  const isLocked = locked || preparing;
  const editable = canEdit && !isLocked && !busy && !editorBusy;
  const sellable = (saved ?? []).flatMap((id) => {
    const product = byID.get(id);
    return product && usable(product) ? [product] : [];
  });
  const sellableCount = sellable.length;
  const noInfoCount = sellable.filter((product) => product.approved_claims === 0).length;
  useEffect(() => {
    onState({
      unsaved: changed,
      savedCount: saved ? saved.length : 0,
      loaded: state === "ready",
      failed: state === "failed",
      sellableCount,
      noInfoCount,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changed, saved, state, sellableCount, noInfoCount]);

  // Unsaved picks survive leaving Studio (sidebar, Back) and coming back to this session.
  const picksKey = `livento.studio.picks:${stream.id}`;
  useEffect(() => {
    if (state !== "ready" || saved === null) return;
    try {
      if (changed) window.sessionStorage.setItem(picksKey, JSON.stringify(picked));
      else window.sessionStorage.removeItem(picksKey);
    } catch {
      // storage blocked: the picks just do not survive leaving the screen
    }
  }, [changed, picked, state, saved, picksKey]);
  const allChoices = (products || []).filter(
    (product) => !picked.includes(product.id) && usable(product),
  );
  const showFilter = (products || []).filter(usable).length > FILTER_FROM;
  const needle = showFilter ? filter.trim().toLocaleLowerCase("vi") : "";
  const choices = needle
    ? allChoices.filter((product) => product.name.toLocaleLowerCase("vi").includes(needle))
    : allChoices;

  const toggle = (id: string) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  const move = (index: number, by: -1 | 1) =>
    setPicked((current) => {
      const next = [...current];
      const target = index + by;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await api.setSessionProducts(stream.tenant_id, stream.id, picked);
      setSaved(result.product_ids);
      setPicked(result.product_ids);
      setLocked(Boolean(result.locked));
      setMessage({ tone: "good", text: "Đã lưu danh sách sản phẩm của phiên." });
    } catch (error) {
      setMessage({
        tone: "danger",
        text: error instanceof Error ? error.message : "Chưa lưu được. Hãy thử lại.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="session-products-summary" aria-label="Sản phẩm của phiên">
      <div className="session-products-head">
        <strong>
          <Package size={15} aria-hidden="true" /> Sản phẩm giới thiệu
          {state === "ready" ? ` (${picked.length})` : ""}
        </strong>
      </div>
      {state === "loading" && <small>Đang tải…</small>}
      {state === "failed" && (
        <small role="alert">
          Chưa tải được danh sách sản phẩm của phiên.{" "}
          <button
            type="button"
            className="session-products-link"
            onClick={() => setReloadTick((tick) => tick + 1)}
          >
            Thử lại
          </button>
        </small>
      )}
      {state === "ready" && (
        <>
          <small>
            {isLocked
              ? "Danh sách đã khóa vì phiên đã bắt đầu chuẩn bị."
              : SCRIPT_FIRST_FLOW
                ? "Chọn và sắp thứ tự rồi lưu trước khi soạn kịch bản. Nếu đổi sản phẩm sau khi soạn, bạn cần soạn lại phần đã đổi."
                : "Chọn và sắp thứ tự. Lưu trước khi bấm “Bắt đầu chuẩn bị”, sau đó danh sách bị khóa."}
          </small>
          {picked.length === 0 && (
            <small className="session-products-empty">Chưa chọn sản phẩm nào.</small>
          )}
          {picked.length > 0 && (
            <ol className="session-products-list" aria-label="Thứ tự giới thiệu">
              {picked.map((id, index) => {
                const product = byID.get(id);
                const note = !product
                  ? "Sản phẩm đã xóa, AI không dùng"
                  : !usable(product)
                    ? "AI chưa dùng (nháp hoặc đã lưu trữ)"
                    : product.approved_claims === 0
                      ? "Chưa có thông tin nào được duyệt"
                      : `${money.format(product.price_vnd)} đ · ${product.approved_claims} điều đã duyệt`;
                return (
                  <li key={id}>
                    <span>
                      <strong>{product ? product.name : "Sản phẩm"}</strong>
                      <small className="session-products-note"> · {note}</small>
                    </span>
                    {editable && (
                      <span className="session-products-actions">
                        <button
                          type="button"
                          aria-label={`Đưa ${product?.name || "sản phẩm"} lên trước`}
                          disabled={index === 0}
                          onClick={() => move(index, -1)}
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Đưa ${product?.name || "sản phẩm"} xuống sau`}
                          disabled={index === picked.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Bỏ ${product?.name || "sản phẩm"} khỏi phiên`}
                          onClick={() => toggle(id)}
                        >
                          Bỏ
                        </button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {editable && allChoices.length > 0 && (
            <div className="session-products-add">
              <small>Thêm vào phiên:</small>
              {showFilter && (
                <input
                  className="session-products-search"
                  type="search"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                  placeholder="Tìm theo tên sản phẩm"
                  aria-label="Tìm sản phẩm để thêm vào phiên"
                />
              )}
              {choices.length === 0 && <small>Không có sản phẩm nào khớp.</small>}
              {choices.map((product) => (
                <button
                  type="button"
                  key={product.id}
                  className="session-products-chip"
                  onClick={() => toggle(product.id)}
                >
                  + {product.name}
                </button>
              ))}
            </div>
          )}
          {!isLocked && (products || []).filter(usable).length === 0 && (
            <div className="session-products-first">
              <small className="session-products-empty">
                Bạn chưa có sản phẩm đang bán nào để giới thiệu. Thêm sản phẩm rồi quay lại: Studio
                giữ nguyên phiên bạn đang chuẩn bị.
              </small>
              {editable && (
                <button
                  type="button"
                  className="studio-primary-button"
                  onClick={() => onManage("add")}
                >
                  {(products || []).length === 0 ? "Thêm sản phẩm đầu tiên" : "Thêm sản phẩm mới"}
                </button>
              )}
            </div>
          )}
          {editable && (
            <div className="session-products-footer">
              <button
                type="button"
                className="studio-secondary-button"
                disabled={!changed}
                onClick={() => void save()}
              >
                {changed ? "Lưu danh sách sản phẩm" : "Đã lưu"}
              </button>
              <button
                type="button"
                className="session-products-link"
                onClick={() => {
                  if (
                    !changed ||
                    window.confirm(
                      "Bạn chưa lưu danh sách sản phẩm. Rời đi sẽ bỏ phần vừa chọn. Tiếp tục?",
                    )
                  )
                    onManage();
                }}
              >
                Thêm hoặc sửa thông tin sản phẩm
              </button>
            </div>
          )}
          {message && (
            <small className={`session-products-message ${message.tone}`} role="status">
              {message.text}
            </small>
          )}
          <SessionOrderSettings
            tenantID={stream.tenant_id}
            sessionID={stream.id}
            reloadKey={(saved ?? []).join(",")}
          />
        </>
      )}
    </section>
  );
}
