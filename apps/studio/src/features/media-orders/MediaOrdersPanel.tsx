import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../../api";
import {
  BUY_PLAN_HREF,
  CONTROL_CHARS_TEXT,
  hasControlChars,
  FIX_REASONS,
  SAMPLES_PLACEHOLDER,
  TERMS_PLACEHOLDER,
  canCancel,
  canDownloadResults,
  canReply,
  cloneForm,
  deliveryPromise,
  deliveryText,
  STATUS_LABEL,
  fixAvailability,
  fixReasonLabel,
  fixRuleText,
  fixStateText,
  orderErrorText,
  orderStatusNote,
  parseBalances,
  statusLabel,
  typeLabel,
  unitLabel,
  validateFix,
  type MediaOrder,
  type MediaOrderConfig,
  type OrderForm,
  type OrderType,
  type UnitBalances,
} from "./model";
import { fileRoleLabel, formGroups, riskChips } from "./briefOptions";
import { ACCEPT, Field, NoticeLine, UploadPicker, useUploads, type Notice } from "./formParts";
import { OrderFormView } from "./OrderFormView";

type Tab = "photo" | "video" | "orders" | "info";

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("vi-VN") : "");

// Hạn giao hiện trên thẻ đơn: cam kết khi đang làm, tạm dừng khi chờ bổ sung, ngày giao khi xong.
function dueText(o: MediaOrder): string {
  if (o.status === "new" || o.status === "in_progress" || o.status === "redo_in_progress")
    return `Cam kết giao trong ${deliveryPromise(o.order_type, o.quantity).hours} giờ làm việc`;
  if (o.status === "needs_info") return "Đang tạm dừng, chờ bạn bổ sung";
  if (o.status === "delivered" && o.delivered_at) return `Đã giao ${fmt(o.delivered_at)}`;
  return "";
}

const HISTORY_LABEL: Record<string, string> = {
  created: "Đã đặt đơn",
  accepted: "Đội ngũ nhận làm",
  fix_requested: "Bạn yêu cầu sửa lỗi",
  info_replied: "Bạn đã bổ sung thông tin",
};
const historyLabel = (type: string): string =>
  HISTORY_LABEL[type] ?? STATUS_LABEL[type as keyof typeof STATUS_LABEL] ?? "Cập nhật đơn";

function FixForm({
  tenantID,
  fixWindowDays,
  order,
  onDone,
}: {
  fixWindowDays: number;
  tenantID: string;
  order: MediaOrder;
  onDone: (o: MediaOrder) => void;
}) {
  const results = order.files.filter((f) => f.role === "result" && f.status === "ready");
  const [reason, setReason] = useState("");
  const [fileIDs, setFileIDs] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = validateFix({ reason, fileIDs, note });
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      onDone(
        await api.requestMediaOrderFix(tenantID, order.id, {
          reason,
          file_ids: fileIDs,
          ...(note.trim() ? { note: note.trim() } : {}),
        }),
      );
    } catch (error) {
      setNotice({ tone: "danger", text: orderErrorText(error).text });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="media-orders__form" onSubmit={(e) => void submit(e)} noValidate>
      <p>{fixRuleText(fixWindowDays)}</p>
      <fieldset className="media-orders__fieldset">
        <legend>Lý do</legend>
        {FIX_REASONS.map((r) => (
          <label key={r.code} className="media-orders__choice">
            <input
              type="radio"
              name="fix-reason"
              checked={reason === r.code}
              onChange={() => setReason(r.code)}
            />
            <span>{r.label}</span>
          </label>
        ))}
        {errors.reason && <small className="media-orders__error">{errors.reason}</small>}
      </fieldset>
      <fieldset className="media-orders__fieldset">
        <legend>
          {order.order_type === "photo"
            ? "Ảnh bị lỗi (nếu chỉ một vài ảnh)"
            : "Video bị lỗi (nếu chỉ một vài video)"}
        </legend>
        {results.map((f) => (
          <label key={f.id} className="media-orders__choice">
            <input
              type="checkbox"
              checked={fileIDs.includes(f.id)}
              onChange={(e) =>
                setFileIDs((v) => (e.target.checked ? [...v, f.id] : v.filter((x) => x !== f.id)))
              }
            />
            <span>{f.file_name}</span>
          </label>
        ))}
        {errors.files && <small className="media-orders__error">{errors.files}</small>}
      </fieldset>
      <Field label="Mô tả lỗi (không bắt buộc, nên có)" error={errors.note}>
        <textarea
          rows={3}
          value={note}
          maxLength={2000}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <NoticeLine notice={notice} />
      <button type="submit" className="studio-primary-button" disabled={busy}>
        {busy ? "Đang gửi…" : "Gửi yêu cầu sửa lỗi"}
      </button>
    </form>
  );
}

function OrderDetail({
  tenantID,
  initial,
  config,
  onChanged,
  onBack,
  onClone,
}: {
  tenantID: string;
  config: MediaOrderConfig;
  initial: MediaOrder;
  onChanged: () => void;
  onBack: () => void;
  onClone: (order: MediaOrder) => void;
}) {
  const [order, setOrder] = useState(initial);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [fixing, setFixing] = useState(false);
  const [link, setLink] = useState<{ url: string; name: string } | null>(null);
  const replyLimit = order.order_type === "photo" ? config.maxPhotoInputs : config.maxVideoInputs;
  const replyRoom = Math.max(0, replyLimit - order.files.filter((f) => f.role === "input").length);
  const replyUploads = useUploads(tenantID, config, replyRoom);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    const c = new AbortController();
    api
      .getMediaOrder(tenantID, initial.id, c.signal)
      .then((o) => !c.signal.aborted && setOrder(o))
      .catch((error: unknown) => {
        if (!c.signal.aborted) setNotice({ tone: "danger", text: orderErrorText(error).text });
      });
    return () => c.abort();
  }, [tenantID, initial.id]);

  // Resolves true only when the API confirmed the action, so callers clear input only on success.
  async function act(work: () => Promise<MediaOrder>, okText: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setNotice(null);
    try {
      setOrder(await work());
      setNotice({ tone: "good", text: okText });
      onChanged();
      return true;
    } catch (error) {
      setNotice({ tone: "danger", text: orderErrorText(error).text });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function download(fileID: string) {
    setLink(null);
    // Open the tab inside the click, before awaiting the API, so popup blockers allow it.
    const tab = window.open("about:blank", "_blank");
    try {
      const d = await api.mediaOrderDownloadURL(tenantID, order.id, fileID);
      if (tab) {
        tab.opener = null;
        tab.location.href = d.url;
      } else setLink({ url: d.url, name: d.file_name });
    } catch (error) {
      tab?.close();
      setNotice({ tone: "danger", text: orderErrorText(error).text });
    }
  }

  const results = order.files.filter((f) => f.role === "result");
  const inputs = order.files.filter((f) => f.role === "input");
  const fix = fixAvailability(order, now);
  const groups = formGroups(order.form);
  const chips = riskChips(order.form);
  const productName = typeof order.form.product_name === "string" ? order.form.product_name : "";
  const showFixBox = !order.fix_request && order.status === "delivered";

  return (
    <article className="media-orders__detail">
      <button type="button" className="studio-secondary-button media-orders__back" onClick={onBack}>
        Quay lại danh sách
      </button>

      <header className="media-orders__head">
        <div className="media-orders__head-top">
          <p className="media-orders__eyebrow">
            Đơn {order.code} · {typeLabel(order.order_type)}
          </p>
          <span className={`media-orders__status is-${order.status}`}>
            {statusLabel(order.status)}
          </span>
        </div>
        <h3>{productName || `Đơn ${order.code}`}</h3>
        <p className="media-orders__muted">{orderStatusNote(order)}</p>
      </header>

      <NoticeLine notice={notice} />
      {link && (
        <p role="status">
          Trình duyệt đã chặn cửa sổ tải về.{" "}
          <a href={link.url} target="_blank" rel="noopener noreferrer">
            Bấm vào đây để tải {link.name}
          </a>
        </p>
      )}

      <section className="media-orders__block" aria-label="Tóm tắt">
        <h4>Tóm tắt</h4>
        <dl className="media-orders__kv">
          <div>
            <dt>Số lượng</dt>
            <dd>
              {order.quantity} {order.order_type === "photo" ? "ảnh" : "video"}
            </dd>
          </div>
          <div>
            <dt>Đã trừ</dt>
            <dd>
              {order.units_charged} {unitLabel(order.unit_kind)}
            </dd>
          </div>
          <div>
            <dt>Đặt lúc</dt>
            <dd>{fmt(order.created_at)}</dd>
          </div>
          {order.delivered_at && (
            <div>
              <dt>Giao lúc</dt>
              <dd>{fmt(order.delivered_at)}</dd>
            </div>
          )}
        </dl>
        <p className="media-orders__due">{deliveryText(order.order_type, order.quantity)}</p>
      </section>

      {order.info_request && (
        <section className="media-orders__block is-attention" aria-label="Cần bổ sung">
          <h4>Đội ngũ cần bạn bổ sung</h4>
          <p>{order.info_request}</p>
          {canReply(order) && (
            <form
              className="media-orders__reply"
              onSubmit={(e) => {
                e.preventDefault();
                if (!reply.trim())
                  return setNotice({ tone: "danger", text: "Hãy nhập nội dung trả lời." });
                if (hasControlChars(reply))
                  return setNotice({ tone: "danger", text: CONTROL_CHARS_TEXT });
                if (replyUploads.uploading)
                  return setNotice({
                    tone: "danger",
                    text: "Ảnh đang được tải lên. Hãy đợi một chút.",
                  });
                if (replyUploads.failed)
                  return setNotice({
                    tone: "danger",
                    text: "Có ảnh chưa tải lên được. Hãy bỏ ảnh lỗi rồi tải lại, hoặc bỏ ảnh đó.",
                  });
                void act(
                  () =>
                    api.replyMediaOrder(tenantID, order.id, reply.trim(), replyUploads.readyIDs),
                  "Đã gửi câu trả lời. Đơn đã vào lại hàng đợi.",
                ).then((ok) => {
                  if (!ok) return;
                  setReply("");
                  replyUploads.clear();
                });
              }}
            >
              <textarea
                rows={3}
                value={reply}
                maxLength={2000}
                aria-label="Câu trả lời"
                placeholder="Nhập câu trả lời của bạn"
                onChange={(e) => setReply(e.target.value)}
              />
              <UploadPicker
                label="Ảnh bổ sung (không bắt buộc)"
                uploads={replyUploads}
                accept={ACCEPT.product(config)}
                maxFiles={replyRoom}
              />
              <button type="submit" className="studio-primary-button" disabled={busy}>
                Gửi câu trả lời
              </button>
            </form>
          )}
        </section>
      )}

      {canDownloadResults(order) && results.length > 0 && (
        <section className="media-orders__block" aria-label="Kết quả">
          <h4>Kết quả giao hàng</h4>
          {order.delivery_note && <p>Ghi chú giao hàng: {order.delivery_note}</p>}
          {order.files_expire_at && (
            <p className="media-orders__muted">File được lưu đến {fmt(order.files_expire_at)}.</p>
          )}
          <ul className="media-orders__files is-results">
            {results.map((f) => (
              <li key={f.id}>
                <span>{f.file_name}</span>
                <button
                  type="button"
                  className="studio-secondary-button"
                  disabled={f.status !== "ready"}
                  onClick={() => void download(f.id)}
                >
                  {f.status === "ready" ? "Tải về" : "Đã hết hạn lưu"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!canDownloadResults(order) && order.delivery_note && (
        <p>Ghi chú giao hàng: {order.delivery_note}</p>
      )}

      {order.fix_request && (
        <section className="media-orders__block" aria-label="Yêu cầu sửa lỗi">
          <h4>Yêu cầu sửa lỗi: {fixReasonLabel(order.fix_request.reason)}</h4>
          <p>{fixStateText(order, now)}</p>
        </section>
      )}
      {showFixBox && (
        <section className="media-orders__block" aria-label="Sửa lỗi">
          <h4>Sửa lỗi</h4>
          <p>{fixStateText(order, now)}</p>
          {fix.ok && !fixing && (
            <button
              type="button"
              className="studio-secondary-button"
              onClick={() => setFixing(true)}
            >
              Yêu cầu sửa lỗi
            </button>
          )}
          {fix.ok && fixing && (
            <FixForm
              tenantID={tenantID}
              fixWindowDays={config.fixWindowDays}
              order={order}
              onDone={(o) => {
                setOrder(o);
                setFixing(false);
                setNotice({ tone: "good", text: "Đã gửi yêu cầu sửa lỗi." });
                onChanged();
              }}
            />
          )}
        </section>
      )}

      {(groups.length > 0 || chips.length > 0) && (
        <section className="media-orders__block" aria-label="Thông tin yêu cầu">
          <h4>Thông tin yêu cầu</h4>
          {chips.length > 0 && (
            <ul className="media-orders__chips" aria-label="Lưu ý của đơn">
              {chips.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
          {groups.map((g) => (
            <div key={g.title} className="media-orders__subgroup">
              <h5>{g.title}</h5>
              <dl className="media-orders__kv is-stack">
                {g.rows.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </section>
      )}

      {inputs.length > 0 && (
        <section className="media-orders__block" aria-label="Tệp đã tải">
          <h4>Ảnh bạn đã gửi ({inputs.length})</h4>
          <ul className="media-orders__files is-inputs">
            {inputs.map((f) => (
              <li key={f.id}>
                <span>{f.file_name}</span>
                <small>{fileRoleLabel(order.form, f.id)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      {order.history.length > 0 && (
        <section className="media-orders__block" aria-label="Lịch sử">
          <h4>Lịch sử đơn</h4>
          <ol className="media-orders__timeline">
            {order.history.map((h, i) => (
              <li key={`${h.type}-${i}`}>
                <strong>{historyLabel(h.type)}</strong>
                <small>{fmt(h.created_at)}</small>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="media-orders__actions">
        <button type="button" className="studio-secondary-button" onClick={() => onClone(order)}>
          Nhân bản đơn
        </button>
        {canCancel(order) && (
          <button
            type="button"
            className="studio-secondary-button"
            disabled={busy}
            onClick={() =>
              void act(
                () => api.cancelMediaOrder(tenantID, order.id),
                "Đã hủy đơn. Lượt đang được hoàn lại vào ví.",
              )
            }
          >
            Hủy đơn và nhận lại lượt
          </button>
        )}
      </div>
      <small className="media-orders__muted">
        Nhân bản chép lại thông tin đơn, không chép ảnh. Hãy tải ảnh mới (ví dụ màu khác).
      </small>
    </article>
  );
}

function OrdersView({
  tenantID,
  config,
  refreshKey,
  focusID,
  onChanged,
  onClone,
}: {
  tenantID: string;
  config: MediaOrderConfig;
  refreshKey: number;
  focusID: string;
  onChanged: () => void;
  onClone: (order: MediaOrder) => void;
}) {
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error"; text: string }
    | { status: "ready"; orders: MediaOrder[]; hasMore: boolean }
  >({ status: "loading" });
  const [open, setOpen] = useState<MediaOrder | null>(null);
  const [reload, setReload] = useState(0);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const c = new AbortController();
    setState({ status: "loading" });
    api
      .listMediaOrders(tenantID, 0, c.signal)
      .then((r) => {
        if (c.signal.aborted) return;
        setState({ status: "ready", ...r });
        if (focusID) setOpen((cur) => cur ?? r.orders.find((o) => o.id === focusID) ?? null);
      })
      .catch((error: unknown) => {
        if (!c.signal.aborted) setState({ status: "error", text: orderErrorText(error).text });
      });
    return () => c.abort();
  }, [tenantID, refreshKey, reload, focusID]);

  async function loadMore() {
    if (state.status !== "ready" || more) return;
    setMore(true);
    try {
      const r = await api.listMediaOrders(tenantID, state.orders.length);
      setState({ status: "ready", orders: [...state.orders, ...r.orders], hasMore: r.hasMore });
    } catch {
      /* keep what is shown; the button stays for another try */
    } finally {
      setMore(false);
    }
  }

  if (open)
    return (
      <OrderDetail
        key={open.id}
        tenantID={tenantID}
        config={config}
        initial={open}
        onBack={() => setOpen(null)}
        onClone={onClone}
        onChanged={() => {
          onChanged();
          setReload((n) => n + 1);
        }}
      />
    );
  if (state.status === "loading") return <p role="status">Đang tải danh sách đơn…</p>;
  if (state.status === "error")
    return (
      <div role="alert">
        <p>{state.text}</p>
        <button
          type="button"
          className="studio-secondary-button"
          onClick={() => setReload((n) => n + 1)}
        >
          Thử lại
        </button>
      </div>
    );
  if (state.orders.length === 0)
    return <p>Bạn chưa có đơn ảnh hoặc video nào. Chọn “Đặt ảnh” hoặc “Đặt video” để bắt đầu.</p>;
  return (
    <div>
      <ul className="media-orders__list">
        {state.orders.map((o) => {
          const name = typeof o.form.product_name === "string" ? o.form.product_name : "";
          const due = dueText(o);
          return (
            <li key={o.id}>
              <button
                type="button"
                className={`media-orders__order is-${o.status}`}
                onClick={() => setOpen(o)}
              >
                <span className="media-orders__order-top">
                  <span className="media-orders__order-title">{name || `Đơn ${o.code}`}</span>
                  <span className={`media-orders__status is-${o.status}`}>
                    {statusLabel(o.status)}
                  </span>
                </span>
                <span className="media-orders__order-meta">
                  {o.code} · {typeLabel(o.order_type)} × {o.quantity}
                </span>
                {due && <span className="media-orders__order-due">{due}</span>}
                <small>
                  Trừ {o.units_charged} {unitLabel(o.unit_kind)} · Đặt {fmt(o.created_at)}
                </small>
              </button>
            </li>
          );
        })}
      </ul>
      {state.hasMore && (
        <button
          type="button"
          className="studio-secondary-button"
          disabled={more}
          onClick={() => void loadMore()}
        >
          Xem thêm
        </button>
      )}
    </div>
  );
}

// Frame and position only: the sample images and the legal wording are filled in later by the team.
function InfoView({ config }: { config: MediaOrderConfig }) {
  return (
    <div className="media-orders__info">
      <section aria-labelledby="mo-samples">
        <h3 id="mo-samples">Ảnh và video mẫu</h3>
        <div className="media-orders__samples">
          <div className="media-orders__placeholder" data-slot="photo-samples">
            <strong>Ảnh mẫu</strong>
            <p>{SAMPLES_PLACEHOLDER}</p>
          </div>
          <div className="media-orders__placeholder" data-slot="video-samples">
            <strong>Video mẫu</strong>
            <p>{SAMPLES_PLACEHOLDER}</p>
          </div>
        </div>
      </section>
      <section aria-labelledby="mo-terms">
        <h3 id="mo-terms">Điều khoản đặt ảnh và video</h3>
        <ul>
          <li>Ảnh: giao trong 24 giờ làm việc (mỗi đơn tối đa {config.maxPhotoQuantity} ảnh).</li>
          <li>
            Video: 1 đến 2 video giao trong 48 giờ làm việc, từ 3 video trở lên giao trong 72 giờ
            làm việc (mỗi đơn tối đa {config.maxVideoQuantity} video).
          </li>
          <li>
            Giờ làm việc: đồng hồ giao hàng tạm dừng khi đơn ở trạng thái “Cần bổ sung” và chạy lại
            từ lúc bạn gửi bổ sung.
          </li>
          <li>
            Mỗi đơn được sửa lỗi 1 lần trong vòng {config.fixWindowDays} ngày kể từ khi giao, với
            lỗi khách quan, không trừ thêm lượt.
          </li>
          <li>File kết quả được lưu {config.retentionDays} ngày kể từ khi giao.</li>
          <li>Ảnh dùng lượt ảnh, video dùng lượt video. Hai loại lượt không đổi cho nhau.</li>
        </ul>
        <div className="media-orders__placeholder" data-slot="terms">
          <p>{TERMS_PLACEHOLDER}</p>
        </div>
      </section>
    </div>
  );
}

export function MediaOrdersPanel({
  tenantID,
  config,
}: {
  tenantID: string;
  config: MediaOrderConfig;
}) {
  const [tab, setTab] = useState<Tab>("photo");
  const [balances, setBalances] = useState<UnitBalances>({ photo: null, video: null });
  const [refreshKey, setRefreshKey] = useState(0);
  const [created, setCreated] = useState<{ id: string; code: string } | null>(null);
  // Nhân bản đơn: brief chép từ đơn cũ (không có file), mở lại form đúng loại.
  const [draft, setDraft] = useState<{
    type: OrderType;
    form: OrderForm;
    quantity: number;
    n: number;
  } | null>(null);

  const loadBalances = useCallback(() => {
    void api.getUnitBalances(tenantID).then((raw) => setBalances(parseBalances(raw)));
  }, [tenantID]);
  useEffect(() => {
    if (config.enabled) loadBalances();
  }, [config.enabled, loadBalances]);

  if (!config.enabled)
    return (
      <section className="studio-content-summary" role="status">
        <strong>Tính năng đặt ảnh và video chưa mở</strong>
        <p>Chúng tôi sẽ thông báo khi bạn có thể đặt ảnh và video làm thủ công.</p>
      </section>
    );

  const tabs: Array<[Tab, string]> = [
    ["photo", "Đặt ảnh"],
    ["video", "Đặt video"],
    ["orders", "Đơn của tôi"],
    ["info", "Ảnh mẫu và điều khoản"],
  ];

  return (
    <div className="media-orders">
      <p className="media-orders__balances" aria-live="polite">
        Lượt ảnh còn lại: <strong>{balances.photo ?? "—"}</strong> · Lượt video còn lại:{" "}
        <strong>{balances.video ?? "—"}</strong>
      </p>
      <div role="tablist" aria-label="Đặt ảnh và video" className="media-orders__tabs">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? "is-active" : undefined}
            onClick={() => {
              setTab(key);
              setDraft(null); // a clone belongs to one visit of its own form
              setCreated(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {created && tab === "orders" && (
          <p className="media-orders__notice is-good" role="status">
            Đã đặt đơn {created.code}. Hệ thống đã trừ lượt và đội ngũ sẽ bắt đầu làm sớm.
          </p>
        )}
        {(tab === "photo" || tab === "video") && (
          <OrderFormView
            key={`${tab}-${draft?.n ?? 0}`}
            type={tab}
            tenantID={tenantID}
            config={config}
            draft={draft?.type === tab ? draft : null}
            onReview={loadBalances}
            balances={balances}
            onCreated={(o) => {
              setDraft(null);
              setCreated({ id: o.id, code: o.code });
              setRefreshKey((n) => n + 1);
              loadBalances();
              setTab("orders");
            }}
          />
        )}
        {tab === "orders" && (
          <OrdersView
            tenantID={tenantID}
            config={config}
            refreshKey={refreshKey}
            focusID={created?.id ?? ""}
            onChanged={loadBalances}
            onClone={(o) => {
              const c = cloneForm(o);
              setDraft({
                type: c.type,
                form: c.form,
                quantity: c.quantity,
                n: (draft?.n ?? 0) + 1,
              });
              setCreated(null);
              setTab(c.type);
            }}
          />
        )}
        {tab === "info" && <InfoView config={config} />}
      </div>
    </div>
  );
}
