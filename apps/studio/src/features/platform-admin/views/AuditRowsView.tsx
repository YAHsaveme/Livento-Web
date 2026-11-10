import { useEffect, useRef, useState, type FormEvent } from "react";
import { AdminState, type AdminStateKind } from "../components/AdminState";
import { DataTable } from "../components/DataTable";
import {
  appendAuditRows,
  auditFilterProblem,
  auditOutcomeLabels,
  auditOutcomes,
  vietnamToday,
  type AuditRow,
  type AuditRowsPage,
  type AuditRowsQuery,
} from "../auditRowsContracts";

const pageSize = 25;
const blank = { operator: "", route: "", outcome: "", from: "", to: "" };
type Filters = typeof blank;
const when = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

function failure(error: unknown): AdminStateKind {
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? Number((error as { status?: unknown }).status)
      : 0;
  return status === 401 || status === 403
    ? "forbidden"
    : status === 404
      ? "disabled"
      : "unavailable";
}

/** Row-level administrator access log: filters apply as a whole, "Tải thêm" appends the next page. */
export function AuditRowsView({
  load,
  preview = false,
}: {
  load: (query: AuditRowsQuery, signal: AbortSignal) => Promise<AuditRowsPage>;
  preview?: boolean;
}) {
  const [draft, setDraft] = useState<Filters>(blank);
  const [applied, setApplied] = useState<Filters>(blank);
  const [problem, setProblem] = useState("");
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState<"loading" | "more" | "done" | AdminStateKind>("loading");
  const [moreError, setMoreError] = useState(false);
  const [retry, setRetry] = useState(0);
  const offset = useRef(0);
  const asOf = useRef("");
  const controller = useRef<AbortController | null>(null);
  const loadPage = useRef<(append: boolean) => void>(() => undefined);
  loadPage.current = (append) => {
    controller.current?.abort();
    const mine = new AbortController();
    controller.current = mine;
    const start = append ? offset.current : 0;
    if (!append) asOf.current = new Date().toISOString(); // pinned for "Tải thêm" until filters change
    setMoreError(false);
    setStatus(append ? "more" : "loading");
    load({ ...applied, limit: pageSize, offset: start, asOf: asOf.current }, mine.signal).then(
      (page) => {
        if (mine.signal.aborted) return;
        offset.current = page.next_offset ?? start + page.items.length;
        setRows((old) => appendAuditRows(append ? old : [], page.items));
        setHasMore(page.has_more);
        setStatus("done");
      },
      (error) => {
        if (mine.signal.aborted) return;
        if (append) {
          setMoreError(true);
          setStatus("done");
        } else setStatus(failure(error));
      },
    );
  };
  useEffect(() => {
    loadPage.current(false);
    return () => controller.current?.abort();
  }, [applied, retry]);
  function submit(event: FormEvent) {
    event.preventDefault();
    const text = auditFilterProblem(draft);
    setProblem(text);
    if (!text) setApplied({ ...draft });
  }
  const failed = status !== "loading" && status !== "more" && status !== "done";
  return (
    <section aria-labelledby="admin-audit-rows-title">
      <h2 id="admin-audit-rows-title">Nhật ký chi tiết</h2>
      <p>
        Từng lượt truy cập khu vực quản trị, mới nhất trước. Chỉ có mã nhân viên, khu vực và kết
        quả; không có dữ liệu khách, mật khẩu hay token. Mặc định hiển thị 24 giờ gần nhất. Việc xem
        nhật ký này cũng được ghi lại.
      </p>
      {preview ? <p role="note">Bản xem trước: dữ liệu mẫu.</p> : null}
      <form className="platform-admin__filters" onSubmit={submit}>
        <label>
          Mã nhân viên
          <input
            value={draft.operator}
            onChange={(e) => setDraft({ ...draft, operator: e.target.value })}
            placeholder="UUID"
            autoComplete="off"
          />
        </label>
        <label>
          Khu vực
          <input
            value={draft.route}
            onChange={(e) => setDraft({ ...draft, route: e.target.value })}
            placeholder="media-orders"
            autoComplete="off"
          />
        </label>
        <label>
          Kết quả
          <select
            value={draft.outcome}
            onChange={(e) => setDraft({ ...draft, outcome: e.target.value })}
          >
            <option value="">Tất cả</option>
            {auditOutcomes.map((o) => (
              <option key={o} value={o}>
                {auditOutcomeLabels[o]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Từ ngày
          <input
            type="date"
            max={vietnamToday()}
            value={draft.from}
            onChange={(e) => setDraft({ ...draft, from: e.target.value })}
          />
        </label>
        <label>
          Đến ngày
          <input
            type="date"
            max={vietnamToday()}
            value={draft.to}
            onChange={(e) => setDraft({ ...draft, to: e.target.value })}
          />
        </label>
        <button type="submit">Lọc</button>
        <button
          type="button"
          className="platform-admin__ghost"
          onClick={() => {
            setDraft(blank);
            setProblem("");
            setApplied(blank);
          }}
        >
          Xóa bộ lọc
        </button>
      </form>
      {problem ? (
        <p role="alert" className="platform-admin__error">
          {problem}
        </p>
      ) : null}
      {failed ? (
        <AdminState
          kind={status as AdminStateKind}
          onRetry={() => setRetry((n) => n + 1)}
          text={{
            forbidden: {
              title: "Chưa có quyền xem nhật ký",
              detail: "Tài khoản này không được phép đọc nhật ký chi tiết.",
            },
            disabled: {
              title: "Nhật ký chi tiết chưa được bật",
              detail: "Máy chủ chưa mở tính năng này.",
            },
          }}
        />
      ) : status === "loading" ? (
        <p role="status">Đang tải nhật ký...</p>
      ) : rows.length === 0 ? (
        <p role="status">Không có lượt truy cập nào khớp bộ lọc.</p>
      ) : (
        <>
          <DataTable<AuditRow>
            caption="Nhật ký truy cập quản trị"
            label="Nhật ký truy cập quản trị"
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              { key: "time", label: "Thời điểm", render: (r) => when(r.recorded_at) },
              {
                key: "operator",
                label: "Nhân viên",
                render: (r) =>
                  r.subject_id ? (
                    <code className="platform-admin__wrap-text">{r.subject_id}</code>
                  ) : (
                    "Chưa đăng nhập"
                  ),
              },
              { key: "route", label: "Khu vực", render: (r) => <code>{r.route}</code> },
              {
                key: "outcome",
                label: "Kết quả",
                render: (r) => auditOutcomeLabels[r.outcome] ?? r.outcome,
              },
              {
                key: "count",
                label: "Số lượt",
                render: (r) => r.event_count.toLocaleString("vi-VN"),
              },
            ]}
          />
          <p role="status" aria-live="polite">
            Đang hiển thị {rows.length.toLocaleString("vi-VN")} dòng.
          </p>
          {moreError ? (
            <p role="alert" className="platform-admin__error">
              Chưa tải thêm được. Thử lại.
            </p>
          ) : null}
          {hasMore && offset.current <= 10000 ? (
            <button
              type="button"
              disabled={status === "more"}
              onClick={() => loadPage.current(true)}
            >
              {status === "more" ? "Đang tải…" : "Tải thêm"}
            </button>
          ) : (
            <p>Đã hiển thị hết.</p>
          )}
        </>
      )}
    </section>
  );
}
