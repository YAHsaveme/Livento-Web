import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, ImageIcon, Inbox, Search, Video, X } from "lucide-react";
import { fold } from "../AdminNavigation";
import { MediaOrderNotes } from "./MediaOrderNotes";
import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";
import {
  fixReasonLabels,
  historyLabels,
  mediaOrderStatuses,
  mediaStatusLabels,
  mediaTypeLabels,
  orderActions,
  type MediaFile,
  type MediaOrderStatus,
  type TeamOrder,
} from "../mediaOrderContracts";
import { mediaOrderErrorText, type MediaOrderQuery, type MediaOrdersApi } from "../mediaOrdersApi";
import { useAdminQuery } from "../useAdminQuery";
import {
  FIXED_RULES_TEXT,
  fileRoleLabel,
  formEntries,
  formVersionOf,
  riskChips,
} from "../../media-orders/briefOptions";

const pageSize = 25;
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—";
const unitLabel = (order: TeamOrder) =>
  `${order.units_charged} lượt ${order.unit_kind === "photo" ? "ảnh" : "video"}`;
const kb = (bytes: number) =>
  bytes >= 1 << 20
    ? `${(bytes / (1 << 20)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
type Tone = "info" | "warn" | "success" | "danger" | "neutral";
const statusTone: Record<MediaOrderStatus, Tone> = {
  new: "info",
  in_progress: "info",
  needs_info: "warn",
  delivered: "success",
  redo_in_progress: "warn",
  refunded: "danger",
  cancelled: "neutral",
};
// Status is always text plus a dot, never colour alone.
function StatusPill({ status }: { status: MediaOrderStatus }) {
  return (
    <span className="platform-admin__status-pill" data-tone={statusTone[status]}>
      {mediaStatusLabels[status]}
    </span>
  );
}
// Progress hint derived only from the order status; the API has no per-step timestamps.
const progressSteps = ["Mới", "Nhận đơn", "Đang làm", "Bàn giao", "Hoàn tất"] as const;
const progressReached: Partial<Record<MediaOrderStatus, number>> = {
  new: 0,
  in_progress: 2,
  needs_info: 2,
  redo_in_progress: 2,
  delivered: 3,
};
const progressHint: Partial<Record<MediaOrderStatus, string>> = {
  new: "Chưa ai nhận đơn.",
  needs_info: "Đang chờ khách bổ sung thông tin.",
  redo_in_progress: "Đang làm lại sau yêu cầu sửa lỗi của khách.",
  delivered: "Đã giao; bước Hoàn tất chưa được hệ thống ghi nhận riêng.",
};
function OrderProgress({ status }: { status: MediaOrderStatus }) {
  const reached = progressReached[status];
  if (reached === undefined)
    return (
      <p className="platform-admin__progress-closed" role="note">
        Đơn đã đóng ({mediaStatusLabels[status].toLowerCase()}), không còn tiến độ xử lý.
      </p>
    );
  return (
    <section className="platform-admin__progress" aria-label="Tiến độ xử lý theo trạng thái đơn">
      <h4>Tiến độ xử lý</h4>
      <ol>
        {progressSteps.map((step, index) => {
          const state = index < reached ? "done" : index === reached ? "current" : "todo";
          return (
            <li
              key={step}
              data-state={state}
              aria-current={state === "current" ? "step" : undefined}
            >
              <span className="platform-admin__progress-dot" aria-hidden="true">
                {state === "done" ? <Check size={14} strokeWidth={3} /> : index + 1}
              </span>
              <span>{step}</span>
              <span className="platform-admin__sr-only">
                {state === "done"
                  ? " (đã qua)"
                  : state === "current"
                    ? " (bước hiện tại)"
                    : " (chưa tới)"}
              </span>
            </li>
          );
        })}
      </ol>
      {progressHint[status] ? <p>{progressHint[status]}</p> : null}
    </section>
  );
}
// Cờ rủi ro server đã tính (form.risk_flags) hiện dạng chip; không có cờ thì không hiện gì.
function RiskChips({ form }: { form: Record<string, unknown> }) {
  const chips = riskChips(form);
  if (!chips.length) return null;
  return (
    <ul className="platform-admin__chips" aria-label="Cờ rủi ro của đơn">
      {chips.map((c) => (
        <li key={c}>{c}</li>
      ))}
    </ul>
  );
}
// The objective-error table (Phụ lục B of the plan), shown beside the fix decision.
const fixCriteria = [
  [
    "Hình dạng, màu sản phẩm",
    "Khác rõ so với ảnh gốc: sai hình, sai màu, thiếu hoặc thừa chi tiết, sai số lượng.",
    "Khác biệt nhỏ do ánh sáng, góc chụp, nền mà khách không yêu cầu giữ nguyên.",
  ],
  [
    "Chữ, logo, nhãn",
    "Sai, méo, mờ so với ảnh gốc, hoặc chữ chèn sai so với nội dung khách điền.",
    "Khách đổi chữ hoặc logo sau khi giao; ảnh gốc mờ nên không đọc được chữ.",
  ],
  [
    "Lỗi kỹ thuật hình ảnh",
    "Méo hoặc biến dạng, tay hoặc người mẫu lỗi, vật thể lạ, nhiễu, độ phân giải thấp, file không mở được hoặc thiếu.",
    "Chưa đẹp theo cảm nhận nhưng không có lỗi nhìn thấy được.",
  ],
  [
    "Làm sai form",
    "Sai tỷ lệ khung, số lượng, bối cảnh, phong cách, lời thoại hoặc chữ chèn, độ dài so với form.",
    "Yêu cầu mới hoặc khác với form; form để trống hoặc mơ hồ.",
  ],
  [
    "Ảnh gốc, đổi ý, quá hạn",
    "—",
    "Ảnh gốc mờ đã được cảnh báo; đổi ý sau khi giao; quá 7 ngày kể từ lúc giao; đã dùng hết 1 lần sửa.",
  ],
] as const;

export function MediaOrdersView({
  token,
  api,
  preview = false,
}: {
  token: string;
  api: MediaOrdersApi;
  preview?: boolean;
}) {
  const [filters, setFilters] = useState<{ status: string; type: string; assignee: string }>({
    status: "",
    type: "",
    assignee: "",
  });
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const opener = useRef<HTMLElement | null>(null);
  const closeDetail = () => {
    setSelected("");
    window.requestAnimationFrame(() => opener.current?.focus());
  };
  const query: MediaOrderQuery = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.type ? { order_type: filters.type as "photo" | "video" } : {}),
    ...(filters.assignee ? { assignee: filters.assignee as "unassigned" | "me" } : {}),
    sort: "oldest",
    limit: pageSize,
    offset,
  };
  const state = useAdminQuery({
    token,
    key: `media-orders|${JSON.stringify(query)}|${reload}`,
    load: (signal) => api.list(query, signal),
  });
  const setFilter = (patch: Partial<typeof filters>) => {
    setFilters({ ...filters, ...patch });
    setOffset(0);
  };
  const needle = fold(search.trim());
  const orders =
    state.kind === "ready" && needle
      ? state.data.orders.filter((order) =>
          fold(
            [
              order.code,
              mediaTypeLabels[order.order_type],
              mediaStatusLabels[order.status],
              unitLabel(order),
            ].join(" "),
          ).includes(needle),
        )
      : state.kind === "ready"
        ? state.data.orders
        : [];
  // Counts of the page that is on screen only; the API gives no system-wide totals per status.
  const tally =
    state.kind === "ready"
      ? mediaOrderStatuses
          .map(
            (status) =>
              [status, state.data.orders.filter((o) => o.status === status).length] as const,
          )
          .filter(([, count]) => count > 0)
      : [];
  const statusChips: [string, string][] = [
    ["", "Tất cả"],
    ["new,needs_info", "Cần xử lý"],
    ...mediaOrderStatuses.map((status): [string, string] => [status, mediaStatusLabels[status]]),
  ];
  return (
    <section aria-labelledby="admin-media-orders-title" className="platform-admin__media-orders">
      <h2 id="admin-media-orders-title">Đơn ảnh và video</h2>
      <p>
        Hàng đợi đơn khách đặt làm ảnh hoặc video. Đơn cũ nhất hiện trước. Mỗi thao tác được ghi
        nhật ký quản trị.
      </p>
      {preview ? <p role="note">Bản xem trước: dữ liệu mẫu, không gửi tới khách thật.</p> : null}
      <div inert={Boolean(selected)}>
        <div className="platform-admin__chip-filters" role="group" aria-label="Lọc theo trạng thái">
          {statusChips.map(([value, label]) => (
            <button
              key={value || "all"}
              type="button"
              aria-pressed={filters.status === value}
              onClick={() => setFilter({ status: value })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="platform-admin__filters">
          <label className="platform-admin__search-field">
            Tìm trong danh sách
            <span>
              <Search aria-hidden="true" size={18} />
              <input
                type="search"
                value={search}
                placeholder="Mã đơn, loại, trạng thái"
                autoComplete="off"
                onChange={(e) => setSearch(e.target.value)}
              />
            </span>
          </label>
          <label>
            Loại đơn
            <select value={filters.type} onChange={(e) => setFilter({ type: e.target.value })}>
              <option value="">Ảnh và video</option>
              <option value="photo">Ảnh</option>
              <option value="video">Video</option>
            </select>
          </label>
          <label>
            Người nhận
            <select
              value={filters.assignee}
              onChange={(e) => setFilter({ assignee: e.target.value })}
            >
              <option value="">Tất cả</option>
              <option value="unassigned">Chưa ai nhận</option>
              <option value="me">Tôi đang làm</option>
            </select>
          </label>
          <button
            type="button"
            className="platform-admin__ghost"
            onClick={() => setReload(reload + 1)}
          >
            Tải lại danh sách
          </button>
        </div>
        {state.kind === "ready" && tally.length > 0 ? (
          <section
            className="platform-admin__status-tally"
            aria-label="Số đơn trong trang đang xem"
          >
            <p>
              Trong trang đang xem: <strong>{state.data.orders.length} đơn</strong> (không phải tổng
              toàn hệ thống)
            </p>
            <ul>
              {tally.map(([status, count]) => (
                <li key={status} data-tone={statusTone[status]}>
                  <strong>{count}</strong>
                  <span>{mediaStatusLabels[status]}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {state.kind !== "ready" ? (
          <AdminState
            kind={state.kind === "idle" ? "loading" : state.kind}
            onRetry={() => setReload(reload + 1)}
            text={{
              forbidden: {
                title: "Chưa có quyền xử lý đơn",
                detail: "Tài khoản này chưa nằm trong nhóm được xử lý đơn ảnh và video.",
              },
              disabled: {
                title: "Đặt ảnh và video chưa được bật",
                detail: "Tính năng này đang tắt trên hệ thống.",
              },
            }}
          />
        ) : orders.length === 0 ? (
          <div className="platform-admin__empty-state" role="status">
            <Inbox aria-hidden="true" size={32} />
            <strong>Không có đơn nào khớp bộ lọc.</strong>
            <span>
              {needle
                ? "Thử xóa từ khóa tìm kiếm để xem toàn bộ đơn trong trang này."
                : "Đổi trạng thái, loại đơn hoặc người nhận để xem các đơn khác."}
            </span>
            {needle ? (
              <button type="button" onClick={() => setSearch("")}>
                Xóa từ khóa
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <DataTable
              caption="Danh sách đơn ảnh và video"
              label="Danh sách đơn ảnh và video"
              rows={orders}
              rowKey={(order) => order.id}
              columns={[
                { key: "code", label: "Mã đơn", render: (o) => <code>{o.code}</code> },
                {
                  key: "type",
                  label: "Loại",
                  render: (o) => (
                    <span className="platform-admin__type-cell">
                      {o.order_type === "photo" ? (
                        <ImageIcon aria-hidden="true" size={16} />
                      ) : (
                        <Video aria-hidden="true" size={16} />
                      )}
                      {mediaTypeLabels[o.order_type]}
                    </span>
                  ),
                },
                {
                  key: "units",
                  label: "Số lượng · lượt trừ",
                  render: (o) => `${o.quantity} · ${unitLabel(o)}`,
                },
                {
                  key: "status",
                  label: "Trạng thái",
                  render: (o) => <StatusPill status={o.status} />,
                },
                {
                  key: "flags",
                  label: "Cờ rủi ro",
                  render: (o) => <RiskChips form={o.form} />,
                },
                {
                  key: "assignee",
                  label: "Người nhận",
                  render: (o) => (o.assignee ? "Đã có người nhận" : "Chưa ai nhận"),
                },
                { key: "created", label: "Ngày đặt", render: (o) => when(o.created_at) },
                {
                  key: "open",
                  label: "Thao tác",
                  render: (o) => (
                    <button
                      type="button"
                      aria-pressed={selected === o.id}
                      aria-label={`Mở đơn ${o.code}`}
                      onClick={(event) => {
                        opener.current = event.currentTarget;
                        setSelected(o.id);
                      }}
                    >
                      Mở đơn
                    </button>
                  ),
                },
              ]}
            />
            <div className="platform-admin__pager">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - pageSize))}
              >
                Trang trước
              </button>
              <button
                type="button"
                disabled={!state.data.has_more}
                onClick={() => setOffset(offset + pageSize)}
              >
                Trang sau
              </button>
            </div>
          </>
        )}
      </div>
      {selected ? (
        <MediaOrderDetail
          key={selected}
          api={api}
          orderId={selected}
          onClose={closeDetail}
          onChanged={() => setReload((n) => n + 1)}
        />
      ) : null}
    </section>
  );
}

// The refund answer says whether the units are back; only "done" is reported as finished.
const refundDone = (order: TeamOrder) =>
  order.refund_state === "done"
    ? "Đã hoàn lượt và đóng đơn."
    : "Đơn đã đóng nhưng lượt chưa về ví khách (đang chờ). Hệ thống tự thử lại; có thể bấm thử lại sau.";

function MediaOrderDetail({
  api,
  orderId,
  onClose,
  onChanged,
}: {
  api: MediaOrdersApi;
  orderId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [order, setOrder] = useState<TeamOrder | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    api.get(orderId, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setOrder(data);
      },
      (error) => {
        if (!controller.signal.aborted) setLoadError(mediaOrderErrorText(error));
      },
    );
    return () => controller.abort();
  }, [api, orderId]);
  useEffect(() => {
    if (order) title.current?.focus();
  }, [order?.id]);

  // Every action answers with the full order, so the screen never guesses the next state.
  async function run(
    work: () => Promise<TeamOrder>,
    done: string | ((next: TeamOrder) => string),
  ): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const next = await work();
      setOrder(next);
      setMessage(typeof done === "function" ? done(next) : done);
      onChanged();
      return true;
    } catch (error) {
      setFailed(true);
      setMessage(mediaOrderErrorText(error));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function openFile(file: MediaFile) {
    setMessage("");
    setFailed(false);
    try {
      const url = await api.downloadUrl(orderId, file.id, new AbortController().signal);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      setFailed(true);
      setMessage(mediaOrderErrorText(error));
    }
  }
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      // Escape inside a text field belongs to the field: closing here would discard what is being typed.
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || /^(TEXTAREA|INPUT|SELECT)$/.test(target.tagName))
      )
        return;
      event.preventDefault();
      onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  // The order opens in a side drawer, so the detail never sits below a long table.
  const drawer = (children: ReactNode, label: string) => (
    <div className="platform-admin__order-drawer-layer">
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        className="platform-admin__order-drawer-scrim"
        onClick={onClose}
      />
      <aside
        className="platform-admin__customer-detail platform-admin__order-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        {children}
      </aside>
    </div>
  );
  if (loadError)
    return drawer(
      <div role="alert">
        <p>{loadError}</p>
        <button type="button" onClick={onClose}>
          Đóng
        </button>
      </div>,
      "Không tải được đơn",
    );
  if (!order) return drawer(<p role="status">Đang tải đơn...</p>, "Đang tải đơn");
  const can = orderActions(order);
  const inputs = order.files.filter((f) => f.role === "input");
  const results = order.files.filter((f) => f.role === "result");
  return drawer(
    <>
      <div className="platform-admin__customer-detail-head">
        <h3 id="media-order-title" ref={title} tabIndex={-1}>
          Đơn {mediaTypeLabels[order.order_type].toLowerCase()} {order.code}
        </h3>
        <StatusPill status={order.status} />
        <button type="button" onClick={onClose} aria-label="Đóng chi tiết đơn">
          <X aria-hidden="true" size={18} />
          Đóng
        </button>
      </div>
      <div
        role="status"
        aria-live="polite"
        className={failed ? "platform-admin__error" : undefined}
      >
        {busy ? "Đang xử lý…" : message}
      </div>
      <OrderProgress status={order.status} />
      <dl className="platform-admin__wrap-text">
        <dt>Trạng thái</dt>
        <dd>{mediaStatusLabels[order.status]}</dd>
        <dt>Số lượng và lượt đã trừ</dt>
        <dd>
          {order.quantity} · {unitLabel(order)}
        </dd>
        <dt>Ngày đặt</dt>
        <dd>{when(order.created_at)}</dd>
        <dt>Mã không gian làm việc của khách</dt>
        <dd>
          <code>{order.tenant_id}</code>
        </dd>
        {order.info_request ? (
          <>
            <dt>Câu hỏi đã gửi khách</dt>
            <dd>{order.info_request}</dd>
          </>
        ) : null}
        {order.delivered_at ? (
          <>
            <dt>Đã giao lúc</dt>
            <dd>{when(order.delivered_at)}</dd>
            <dt>Hạn khách yêu cầu sửa lỗi</dt>
            <dd>{when(order.fix_deadline)}</dd>
            <dt>File bị xóa lúc</dt>
            <dd>{when(order.files_expire_at)}</dd>
          </>
        ) : null}
        {order.refund_state ? (
          <>
            <dt>Hoàn lượt</dt>
            <dd>
              {order.refund_state === "done"
                ? `Đã hoàn ${unitLabel(order)} cho khách`
                : `Đang chờ hoàn ${unitLabel(order)}: hệ thống ví chưa nhận, sẽ tự thử lại`}
            </dd>
          </>
        ) : null}
        {order.refund_reason ? (
          <>
            <dt>Lý do hoàn lượt</dt>
            <dd>{order.refund_reason}</dd>
          </>
        ) : null}
      </dl>
      <RiskChips form={order.form} />
      <section className="platform-admin__fixed-rules" aria-labelledby="media-order-rules">
        <h4 id="media-order-rules">Luật cố định cho đội</h4>
        <p>{FIXED_RULES_TEXT}</p>
      </section>
      <h4>
        Yêu cầu của khách
        {formVersionOf(order.form) === 2 ? "" : " (đơn dùng form phiên bản cũ)"}
      </h4>
      <dl className="platform-admin__wrap-text">
        {formEntries(order.form).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "—"}</dd>
          </div>
        ))}
      </dl>
      <FileList
        title="File khách gửi"
        files={inputs}
        onOpen={openFile}
        roleOf={formVersionOf(order.form) === 2 ? (id) => fileRoleLabel(order.form, id) : undefined}
      />
      <FileList
        title="File kết quả"
        files={results}
        onOpen={openFile}
        empty="Chưa có file kết quả hiển thị."
      />

      {order.fix_request ? (
        <section aria-labelledby="media-order-fix">
          <h4 id="media-order-fix">Yêu cầu sửa lỗi của khách</h4>
          <p>
            Lý do: {fixReasonLabels[order.fix_request.reason] ?? order.fix_request.reason}
            {order.fix_request.note ? ` — ${order.fix_request.note}` : ""}
          </p>
          <p>
            Tình trạng:{" "}
            {order.fix_request.status === "requested"
              ? "Chờ team quyết định"
              : order.fix_request.status === "accepted"
                ? "Đã chấp nhận, làm lại 1 lần không trừ thêm lượt"
                : `Đã từ chối: ${order.fix_request.decision_reason ?? ""}`}
          </p>
          {order.fix_request.file_ids.length ? (
            <p>Khách đánh dấu {order.fix_request.file_ids.length} file lỗi.</p>
          ) : null}
        </section>
      ) : null}

      <h4>Thao tác</h4>
      {can.claim ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => api.claim(order.id), "Đã nhận đơn.")}
        >
          Nhận đơn
        </button>
      ) : null}
      {can.upload ? (
        <UploadForm
          disabled={busy}
          order={order}
          onUpload={(files, progress) =>
            run(
              () => api.uploadResults(order, files, progress),
              "Đã tải kết quả lên. Kiểm tra rồi bấm giao kết quả.",
            )
          }
        />
      ) : null}
      {can.needsInfo ? (
        <TextAction
          id="needs-info"
          legend="Hỏi khách bổ sung thông tin"
          label="Nội dung gửi khách (khách nhận qua email)"
          button="Gửi câu hỏi, chuyển sang Cần bổ sung"
          max={2000}
          disabled={busy}
          onSubmit={(text) => run(() => api.needsInfo(order.id, text), "Đã gửi câu hỏi cho khách.")}
        />
      ) : null}
      {can.deliver ? (
        <TextAction
          id="deliver"
          legend="Giao kết quả"
          label="Ghi chú gửi khách (không bắt buộc)"
          button="Giao kết quả cho khách"
          max={2000}
          optional
          confirm="Tôi đã đối chiếu kết quả với form và ảnh gốc của khách."
          disabled={busy}
          onSubmit={(text) =>
            run(() => api.deliver(order.id, text), "Đã giao kết quả. Khách nhận email.")
          }
        />
      ) : null}
      {can.decideFix ? (
        <FixDecision
          disabled={busy}
          onDecide={(decision, reason) =>
            run(
              () => api.decideFix(order.id, decision, reason),
              decision === "accept"
                ? "Đã chấp nhận, đơn chuyển sang Đang làm lại."
                : "Đã từ chối, khách nhận lý do.",
            )
          }
        />
      ) : null}
      {can.refundWaiting ? <p role="note">Lượt đang chờ hệ thống xử lý.</p> : null}
      {can.refund && order.refund_state === "pending" && order.refund_reason ? (
        <div>
          <p role="note">
            Lượt chưa về ví của khách. Hệ thống tự thử lại; bấm bên dưới để thử ngay (an toàn, lệnh
            hoàn chỉ thực hiện một lần).
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(() => api.refund(order.id, order.refund_reason ?? ""), refundDone)
            }
          >
            Thử hoàn lượt lại
          </button>
        </div>
      ) : can.refund ? (
        <TextAction
          id="refund"
          legend="Hoàn lượt cho khách"
          label="Lý do hoàn lượt (lưu lại để đối chiếu)"
          button={`Hoàn ${unitLabel(order)} và đóng đơn`}
          max={500}
          confirm={`Tôi xác nhận hoàn ${unitLabel(order)} cho khách; đơn sẽ đóng.`}
          disabled={busy}
          onSubmit={(text) => run(() => api.refund(order.id, text), refundDone)}
        />
      ) : null}
      {!Object.values(can).some(Boolean) ? <p>Đơn đã đóng, không còn thao tác.</p> : null}

      <MediaOrderNotes api={api} orderId={order.id} />

      <h4>Lịch sử đơn</h4>
      <ul>
        {order.history.map((h, i) => (
          <li key={i}>
            {when(h.created_at)} · {historyLabels[h.type] ?? h.type}
            {h.message ? (
              <blockquote className="platform-admin__wrap-text">{h.message}</blockquote>
            ) : null}
          </li>
        ))}
      </ul>
    </>,
    `Đơn ${mediaTypeLabels[order.order_type].toLowerCase()} ${order.code}`,
  );
}

function FileList({
  title,
  files,
  onOpen,
  empty = "Không có file.",
  roleOf,
}: {
  title: string;
  files: MediaFile[];
  onOpen: (file: MediaFile) => void;
  empty?: string;
  roleOf?: (fileID: string) => string;
}) {
  return (
    <section>
      <h4>{title}</h4>
      {files.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <ul>
          {files.map((file) => (
            <li key={file.id} className="platform-admin__wrap-text">
              {roleOf ? <strong>{roleOf(file.id)}: </strong> : null}
              {file.file_name} ({kb(file.size_bytes)}){" "}
              {file.status === "ready" ? (
                <button
                  type="button"
                  onClick={() => onOpen(file)}
                  aria-label={`Mở file ${file.file_name}`}
                >
                  Mở file
                </button>
              ) : (
                "đã xóa theo chính sách lưu trữ"
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function UploadForm({
  order,
  disabled,
  onUpload,
}: {
  order: TeamOrder;
  disabled: boolean;
  onUpload: (files: File[], progress: (done: number) => void) => Promise<boolean>;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [done, setDone] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const accept = order.order_type === "photo" ? "image/jpeg,image/png,image/webp" : "video/mp4";
  async function submit(event: FormEvent) {
    event.preventDefault();
    setDone(0);
    if (await onUpload(files, setDone)) {
      setFiles([]);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <form onSubmit={(e) => void submit(e)}>
      <fieldset disabled={disabled}>
        <legend>Tải kết quả lên</legend>
        <label htmlFor="media-result-files">
          {order.order_type === "photo"
            ? "Chọn ảnh kết quả (jpg, png, webp, tối đa 25 MB mỗi ảnh)"
            : "Chọn video kết quả (mp4, tối đa 300 MB mỗi video)"}
        </label>
        <input
          id="media-result-files"
          ref={input}
          type="file"
          multiple
          accept={accept}
          onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
        />
        <button type="submit" disabled={files.length === 0}>
          Tải {files.length || ""} file lên
        </button>
        {disabled && files.length ? (
          <p>
            Đã tải {done}/{files.length} file…
          </p>
        ) : null}
      </fieldset>
    </form>
  );
}

function TextAction({
  id,
  legend,
  label,
  button,
  max,
  optional = false,
  confirm,
  disabled,
  onSubmit,
}: {
  id: string;
  legend: string;
  label: string;
  button: string;
  max: number;
  optional?: boolean;
  confirm?: string;
  disabled: boolean;
  onSubmit: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [ok, setOk] = useState(false);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit(text.trim()).then((done) => {
          if (done) {
            setText("");
            setOk(false);
          }
        });
      }}
    >
      <fieldset disabled={disabled}>
        <legend>{legend}</legend>
        <label htmlFor={`media-${id}`}>{label}</label>
        <textarea
          id={`media-${id}`}
          rows={3}
          maxLength={max}
          required={!optional}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {confirm ? (
          <label htmlFor={`media-${id}-ok`}>
            <input
              id={`media-${id}-ok`}
              type="checkbox"
              checked={ok}
              onChange={(e) => setOk(e.target.checked)}
            />
            {confirm}
          </label>
        ) : null}
        <button type="submit" disabled={(confirm ? !ok : false) || (!optional && !text.trim())}>
          {button}
        </button>
      </fieldset>
    </form>
  );
}

function FixDecision({
  disabled,
  onDecide,
}: {
  disabled: boolean;
  onDecide: (decision: "accept" | "reject", reason: string) => Promise<boolean>;
}) {
  const [reason, setReason] = useState("");
  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <fieldset disabled={disabled}>
        <legend>Quyết định yêu cầu sửa lỗi</legend>
        <details>
          <summary>Bảng tiêu chí lỗi khách quan</summary>
          <p>Đặt kết quả cạnh form và ảnh gốc; chỉ nhận lỗi kiểm chứng được. Mỗi đơn sửa 1 lần.</p>
          <DataTable
            caption="Tiêu chí lỗi khách quan"
            label="Tiêu chí lỗi khách quan"
            rows={fixCriteria as unknown as (readonly [string, string, string])[]}
            rowKey={(r) => r[0]}
            columns={[
              { key: "g", label: "Nhóm", render: (r) => r[0] },
              { key: "a", label: "Chấp nhận", render: (r) => r[1] },
              { key: "n", label: "Không chấp nhận", render: (r) => r[2] },
            ]}
          />
        </details>
        <button type="button" onClick={() => void onDecide("accept", "")}>
          Chấp nhận, làm lại 1 lần (không trừ thêm lượt)
        </button>
        <label htmlFor="media-fix-reason">
          Lý do từ chối (khách sẽ thấy, nêu đúng mục trong bảng)
        </label>
        <textarea
          id="media-fix-reason"
          rows={3}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <button
          type="button"
          disabled={!reason.trim()}
          onClick={() =>
            void onDecide("reject", reason.trim()).then((done) => done && setReason(""))
          }
        >
          Từ chối yêu cầu
        </button>
      </fieldset>
    </form>
  );
}
