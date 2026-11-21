import { useEffect, useRef, useState } from "react";
import {
  commandSupportCase,
  PlatformReadError,
  readSupportCase,
  readSupportHistory,
  readSupportPage,
  readSupportSummary,
} from "../client";
import {
  isSupportUUID,
  parseSupportCommand,
  supportPriorities,
  supportResolutionCodes,
  supportStatuses,
  type SupportCase,
  type SupportCommand,
  type SupportHistory,
  type SupportPage,
  type SupportPriority,
  type SupportStatus,
  type SupportSummary,
} from "../supportContracts";
import {
  supportQueryString,
  supportSummaryQueryString,
  type SupportFilters,
} from "../supportQuery";
import { useAdminQuery, type AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";

const statusLabels: Record<SupportStatus, string> = {
  new: "Mới",
  open: "Đang xử lý",
  pending: "Chờ phản hồi",
  resolved: "Đã giải quyết",
  closed: "Đã đóng",
};
const priorityLabels: Record<SupportPriority, string> = {
  low: "Thấp",
  normal: "Bình thường",
  high: "Cao",
  urgent: "Khẩn cấp",
};
const categoryLabels = {
  product: "Sản phẩm",
  livestream: "Phát trực tiếp",
  ai_quality: "Chất lượng trợ lý",
  billing: "Thanh toán",
  usability: "Dễ sử dụng",
  support: "Hỗ trợ",
  other: "Khác",
};
const resolutionLabels = {
  solved: "Đã khắc phục",
  duplicate: "Trùng hồ sơ",
  unable_to_reproduce: "Không tái hiện được",
  customer_confirmed: "Khách hàng xác nhận",
  other: "Khác",
};
const eventLabels = {
  create: "Tạo hồ sơ",
  link: "Liên kết",
  assign: "Phân công",
  priority: "Đổi ưu tiên",
  status: "Đổi trạng thái",
};
export const supportTime = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "Chưa có";
function State({ state }: { state: { kind: string } }) {
  return (
    <AdminState
      kind={
        state.kind === "idle"
          ? "loading"
          : (state.kind as "loading" | "forbidden" | "disabled" | "unavailable")
      }
    />
  );
}
function Pagination({
  label,
  offset,
  count,
  limit,
  busy,
  change,
}: {
  label: string;
  offset: number;
  count: number;
  limit: number;
  busy: boolean;
  change: (offset: number) => void;
}) {
  return (
    <nav className="platform-admin__pagination" aria-label={label}>
      <button
        type="button"
        disabled={busy || offset === 0}
        onClick={() => change(Math.max(0, offset - limit))}
      >
        Trang trước
      </button>
      <span>Trang {Math.floor(offset / limit) + 1}</span>
      <button
        type="button"
        disabled={busy || count < limit || offset + limit > 10000}
        onClick={() => change(offset + limit)}
      >
        Trang sau
      </button>
    </nav>
  );
}
export function CustomerCareQueue({
  summary,
  queue,
  busy,
  select,
}: {
  summary: AdminQueryState<SupportSummary>;
  queue: AdminQueryState<SupportPage>;
  busy: boolean;
  select: (id: string) => void;
}) {
  return (
    <>
      <section aria-labelledby="care-summary">
        <h3 id="care-summary">Tổng hợp theo bộ lọc</h3>
        {summary.kind !== "ready" ? (
          <State state={summary} />
        ) : (
          <dl className="platform-admin__care-counts">
            {(["total", ...supportStatuses] as const).map((key) => (
              <div key={key}>
                <dt>{key === "total" ? "Tổng hồ sơ" : statusLabels[key]}</dt>
                <dd>{summary.data[key].toLocaleString("vi-VN")}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      {queue.kind !== "ready" ? (
        <State state={queue} />
      ) : (
        <>
          <DataTable
            caption="Hàng đợi chăm sóc khách hàng"
            label="Bảng hồ sơ chăm sóc khách hàng"
            rows={queue.data.items}
            rowKey={(row) => row.id}
            columns={[
              {
                key: "case",
                label: "Hồ sơ / chủ đề",
                render: (row) => (
                  <>
                    <code>{row.id}</code>
                    <p>{categoryLabels[row.category]}</p>
                    <button type="button" disabled={busy} onClick={() => select(row.id)}>
                      Xem hồ sơ
                    </button>
                  </>
                ),
              },
              {
                key: "state",
                label: "Trạng thái / ưu tiên",
                render: (row) => (
                  <>
                    {statusLabels[row.status]}
                    <br />
                    {priorityLabels[row.priority]}
                  </>
                ),
              },
              {
                key: "ids",
                label: "Mã định danh",
                render: (row) => (
                  <dl>
                    <dt>Người yêu cầu</dt>
                    <dd>
                      <code>{row.requester_id}</code>
                    </dd>
                    <dt>Không gian làm việc</dt>
                    <dd>
                      <code>{row.tenant_id ?? "Chưa có"}</code>
                    </dd>
                    <dt>Người phụ trách</dt>
                    <dd>
                      <code>{row.assignee ?? "Chưa phân công"}</code>
                    </dd>
                  </dl>
                ),
              },
              {
                key: "time",
                label: "Phiên bản / giờ Việt Nam",
                render: (row) => (
                  <>
                    Phiên bản {row.version}
                    <dl>
                      <dt>Tạo</dt>
                      <dd>{supportTime(row.created_at)}</dd>
                      <dt>Cập nhật</dt>
                      <dd>{supportTime(row.updated_at)}</dd>
                      <dt>Giải quyết</dt>
                      <dd>{supportTime(row.resolved_at)}</dd>
                    </dl>
                  </>
                ),
              },
            ]}
          />
          {!queue.data.items.length ? <p>Không có hồ sơ trong trang này.</p> : null}
        </>
      )}
    </>
  );
}
export function CustomerCareDetail({
  data,
  history,
  historyOffset,
  changeHistory,
}: {
  data: SupportCase;
  history: SupportHistory;
  historyOffset: number;
  changeHistory: (offset: number) => void;
}) {
  return (
    <section aria-labelledby="care-detail-title">
      <h3 id="care-detail-title" tabIndex={-1}>
        Chi tiết hồ sơ
      </h3>
      <p>{data.title}</p>
      <p>{data.summary}</p>
      <dl>
        <dt>Mã hồ sơ</dt>
        <dd>
          <code>{data.id}</code>
        </dd>
        <dt>Người yêu cầu</dt>
        <dd>
          <code>{data.requester_id}</code>
        </dd>
        <dt>Không gian làm việc</dt>
        <dd>
          <code>{data.tenant_id ?? "Chưa có"}</code>
        </dd>
        <dt>Người phụ trách</dt>
        <dd>
          <code>{data.assignee ?? "Chưa phân công"}</code>
        </dd>
        <dt>Chủ đề</dt>
        <dd>{categoryLabels[data.category]}</dd>
        <dt>Trạng thái / ưu tiên</dt>
        <dd>
          {statusLabels[data.status]} / {priorityLabels[data.priority]}
        </dd>
        <dt>Phiên bản hiện tại</dt>
        <dd>{data.version}</dd>
        <dt>Tạo (giờ Việt Nam)</dt>
        <dd>{supportTime(data.created_at)}</dd>
        <dt>Cập nhật (giờ Việt Nam)</dt>
        <dd>{supportTime(data.updated_at)}</dd>
        <dt>Giải quyết (giờ Việt Nam)</dt>
        <dd>{supportTime(data.resolved_at)}</dd>
      </dl>
      {data.internal_context ? (
        <details>
          <summary>Ngữ cảnh nội bộ đã che</summary>
          <p>{data.internal_context}</p>
        </details>
      ) : null}
      {data.resolution_code ? (
        <p>
          Kết quả: {resolutionLabels[data.resolution_code]} · {data.resolution_summary}
        </p>
      ) : null}
      <details open>
        <summary>Lịch sử hồ sơ</summary>
        <ol>
          {history.items.map((event) => (
            <li key={event.version}>
              Phiên bản {event.version} · {eventLabels[event.kind]} · {statusLabels[event.status]} ·{" "}
              {priorityLabels[event.priority]}
              <p>
                Người vận hành: <code>{event.operator_subject}</code>; phụ trách:{" "}
                <code>{event.assignee ?? "Chưa phân công"}</code>
              </p>
              {event.resolution_code ? (
                <p>Kết quả: {resolutionLabels[event.resolution_code]}</p>
              ) : null}
              <time dateTime={event.created_at}>{supportTime(event.created_at)}</time>
            </li>
          ))}
        </ol>
        {!history.items.length ? <p>Không có sự kiện trong trang này.</p> : null}
        <Pagination
          label="Phân trang lịch sử hồ sơ"
          offset={historyOffset}
          limit={25}
          count={history.items.length}
          busy={false}
          change={changeHistory}
        />
      </details>
    </section>
  );
}
function Management({
  data,
  busy,
  denied,
  submit,
  open,
  onOpenChange,
}: {
  data: SupportCase;
  busy: boolean;
  denied: boolean;
  submit: (command: SupportCommand) => void;
  open: boolean;
  onOpenChange: (value: boolean) => void;
}) {
  const [priority, setPriority] = useState(data.priority);
  const [assignee, setAssignee] = useState(data.assignee ?? "");
  const [resolution, setResolution] = useState("solved");
  const [text, setText] = useState("");
  const next = supportStatuses[supportStatuses.indexOf(data.status) + 1];
  const base = { purpose: "support_request" as const, expected_version: data.version };
  const statusCommand: SupportCommand | null = next
    ? {
        ...base,
        action: "status",
        status: next,
        ...(next === "resolved"
          ? {
              resolution_code: resolution as SupportCase["resolution_code"],
              resolution_summary: text,
            }
          : {}),
      }
    : null;
  let validStatus = false;
  try {
    if (statusCommand) {
      parseSupportCommand(statusCommand);
      validStatus = true;
    }
  } catch {
    /* Form remains disabled until valid owner-policy text is present. */
  }
  return (
    <details open={open} onToggle={(event) => onOpenChange(event.currentTarget.open)}>
      <summary>Quản lý hồ sơ</summary>
      <p>
        Quyền quản lý được kiểm tra riêng khi gửi lệnh. Để trống mã người phụ trách để bỏ phân công.
      </p>
      <fieldset disabled={busy || denied || data.status === "closed"}>
        <legend>Cập nhật phiên bản {data.version}</legend>
        {next === "resolved" ? (
          <>
            <label>
              Kết quả giải quyết
              <select value={resolution} onChange={(e) => setResolution(e.target.value)}>
                {supportResolutionCodes.slice(1).map((code) => (
                  <option key={code} value={code}>
                    {resolutionLabels[code as keyof typeof resolutionLabels]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tóm tắt giải quyết
              <input
                value={text}
                maxLength={1000}
                onChange={(e) => setText(e.target.value)}
                required
                aria-describedby="care-resolution-help"
              />
            </label>
            <p id="care-resolution-help">
              Nhập nội dung một dòng, tối đa 1.000 ký tự; không nhập thông tin liên hệ, thông tin
              đăng nhập hay mã HTML.
            </p>
          </>
        ) : null}
        {next ? (
          <button
            type="button"
            disabled={!validStatus}
            onClick={() => statusCommand && submit(statusCommand)}
          >
            Chuyển sang {statusLabels[next]}
          </button>
        ) : (
          <p>Hồ sơ đã đóng; không thể chuyển trạng thái tiếp.</p>
        )}
        <label>
          Ưu tiên mới
          <select value={priority} onChange={(e) => setPriority(e.target.value as SupportPriority)}>
            {supportPriorities.map((key) => (
              <option key={key} value={key}>
                {priorityLabels[key]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={priority === data.priority}
          onClick={() => submit({ ...base, action: "priority", priority })}
        >
          Lưu ưu tiên
        </button>
        <label>
          Mã người phụ trách mới
          <input
            value={assignee}
            maxLength={36}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setAssignee(e.target.value)}
            aria-describedby="care-assignee-help"
          />
        </label>
        <p id="care-assignee-help">Chỉ dùng UUID của người vận hành được cấu hình quyền hỗ trợ.</p>
        <button
          type="button"
          disabled={
            assignee === (data.assignee ?? "") || (assignee !== "" && !isSupportUUID(assignee))
          }
          onClick={() => submit({ ...base, action: "assign", assignee })}
        >
          Lưu phân công
        </button>
      </fieldset>
    </details>
  );
}
export function CustomerCareView({ token, revision = 0 }: { token: string; revision?: number }) {
  const [filters, setFilters] = useState<SupportFilters>({});
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState("");
  const [historyOffset, setHistoryOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const [notice, setNotice] = useState("");
  const [manageOpen, setManageOpen] = useState(false);
  const pendingSuccess = useRef<number | null>(null);
  const alive = useRef(true);
  const selectionEpoch = useRef(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      selectionEpoch.current++;
    };
  }, []);
  const query = { limit: 25, offset, ...filters };
  const suffix = `${revision}|${refresh}`;
  const summary = useAdminQuery({
    token,
    key: `support-summary|${supportSummaryQueryString(filters)}|${suffix}`,
    load: (signal) => readSupportSummary(token, filters, signal),
  });
  const queue = useAdminQuery({
    token,
    key: `support-queue|${supportQueryString(query)}|${suffix}`,
    load: (signal) => readSupportPage(token, query, signal),
  });
  const detail = useAdminQuery({
    token,
    enabled: !!selected,
    key: `support-detail|${selected}|${historyOffset}|${suffix}`,
    load: async (signal) => {
      const [data, history] = await Promise.all([
        readSupportCase(token, selected, signal),
        readSupportHistory(token, selected, { limit: 25, offset: historyOffset }, signal),
      ]);
      return { data, history };
    },
  });
  useEffect(() => {
    if (pendingSuccess.current !== null && detail.kind === "ready") {
      const committedVersion = pendingSuccess.current;
      pendingSuccess.current = null;
      setNotice(
        detail.data.data.version >= committedVersion
          ? "Đã cập nhật. Chi tiết và lịch sử đã được tải lại."
          : "Chưa xác minh được phiên bản mới nhất. Tải lại hồ sơ trước khi thao tác tiếp.",
      );
    } else if (pendingSuccess.current !== null && !["idle", "loading"].includes(detail.kind)) {
      pendingSuccess.current = null;
      setNotice(
        "Lệnh đã được ghi nhận nhưng chưa tải được dữ liệu hiện tại. Tải lại hồ sơ trước khi thao tác tiếp.",
      );
    }
  }, [detail]);
  function resetSelection() {
    selectionEpoch.current++;
    pendingSuccess.current = null;
    setSelected("");
    setManageOpen(false);
    setHistoryOffset(0);
    setNotice("");
  }
  async function submit(command: SupportCommand) {
    if (busy || denied || detail.kind !== "ready" || detail.data.data.status === "closed") return;
    const epoch = selectionEpoch.current;
    setBusy(true);
    setNotice("Đang gửi lệnh…");
    try {
      const result = await commandSupportCase(token, selected, command, crypto.randomUUID());
      if (!alive.current || epoch !== selectionEpoch.current) return;
      if (result.version <= detail.data.data.version) throw new Error("STALE_COMMAND_RESULT");
      pendingSuccess.current = result.version;
      setNotice("Lệnh đã được ghi nhận. Đang tải lại chi tiết và lịch sử.");
      setHistoryOffset(0);
      setRefresh((n) => n + 1);
    } catch (error) {
      if (!alive.current || epoch !== selectionEpoch.current) return;
      if (error instanceof PlatformReadError && error.status === 409) {
        setNotice(
          "Hồ sơ đã thay đổi. Đang tải lại chi tiết và lịch sử; hãy kiểm tra trước khi gửi lệnh mới.",
        );
        setHistoryOffset(0);
        setRefresh((n) => n + 1);
      } else if (error instanceof PlatformReadError && [401, 403].includes(error.status)) {
        setDenied(true);
        setNotice("Bạn không có quyền quản lý hồ sơ. Quyền đọc và quản lý được cấp riêng.");
      } else
        setNotice("Không xác nhận được kết quả lệnh. Tải lại hồ sơ để kiểm tra trước khi thử lại.");
    } finally {
      if (alive.current && epoch === selectionEpoch.current) setBusy(false);
    }
  }
  return (
    <section
      className="platform-admin__business-data platform-admin__care"
      aria-labelledby="admin-customer-care-title"
    >
      <h2 id="admin-customer-care-title">Chăm sóc khách hàng</h2>
      <p>
        Quản lý hồ sơ hỗ trợ hiện có. Chỉ hiển thị mã định danh và thông tin do dịch vụ hỗ trợ cung
        cấp; thời gian theo giờ Việt Nam. Danh sách không phụ thuộc khoảng thời gian trên thanh
        chung.
      </p>
      <fieldset className="platform-admin__filters" disabled={busy}>
        <legend>Lọc hàng đợi</legend>
        <label>
          Trạng thái hồ sơ
          <select
            value={filters.status ?? ""}
            onChange={(e) => {
              resetSelection();
              setOffset(0);
              setFilters(({ priority }) => ({
                ...(priority ? { priority } : {}),
                ...(e.target.value ? { status: e.target.value as SupportStatus } : {}),
              }));
            }}
          >
            <option value="">Tất cả</option>
            {supportStatuses.map((key) => (
              <option key={key} value={key}>
                {statusLabels[key]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ưu tiên hồ sơ
          <select
            value={filters.priority ?? ""}
            onChange={(e) => {
              resetSelection();
              setOffset(0);
              setFilters(({ status }) => ({
                ...(status ? { status } : {}),
                ...(e.target.value ? { priority: e.target.value as SupportPriority } : {}),
              }));
            }}
          >
            <option value="">Tất cả</option>
            {supportPriorities.map((key) => (
              <option key={key} value={key}>
                {priorityLabels[key]}
              </option>
            ))}
          </select>
        </label>
      </fieldset>
      <CustomerCareQueue
        summary={summary}
        queue={queue}
        busy={busy}
        select={(id) => {
          selectionEpoch.current++;
          pendingSuccess.current = null;
          setManageOpen(false);
          setSelected(id);
          setHistoryOffset(0);
          setNotice("");
        }}
      />
      {queue.kind === "ready" ? (
        <>
          <Pagination
            label="Phân trang hồ sơ"
            offset={offset}
            limit={25}
            count={queue.data.items.length}
            busy={busy}
            change={(n) => {
              resetSelection();
              setOffset(n);
            }}
          />
          <p>
            Mỗi trang tối đa 25 hồ sơ. Trang tiếp theo có thể trống khi trang hiện tại vừa đủ 25 hồ
            sơ.
          </p>
        </>
      ) : null}
      <p role="status" aria-live="polite">
        {notice}
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setNotice("");
          setRefresh((n) => n + 1);
        }}
      >
        Tải lại hồ sơ
      </button>
      {selected ? (
        detail.kind !== "ready" ? (
          <State state={detail} />
        ) : (
          <>
            <CustomerCareDetail
              data={detail.data.data}
              history={detail.data.history}
              historyOffset={historyOffset}
              changeHistory={(n) => {
                if (!busy) setHistoryOffset(n);
              }}
            />
            <Management
              key={`${selected}|${detail.data.data.version}`}
              data={detail.data.data}
              busy={busy}
              denied={denied}
              open={manageOpen}
              onOpenChange={setManageOpen}
              submit={(command) => void submit(command)}
            />
          </>
        )
      ) : null}
    </section>
  );
}
