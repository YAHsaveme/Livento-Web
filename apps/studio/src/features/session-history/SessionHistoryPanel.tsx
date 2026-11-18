import { formatCredit } from "@livento/web-contract";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { History } from "lucide-react";
import { api } from "../../api";
import { ApiError } from "../../api/errors";
import { Panel } from "../../components/common";
import { usePaged } from "../../components/common/Pager";
import { OrderTrackingBlock } from "../../components/OrderTrackingBlock";
import { streamStatusLabel } from "../../labels";
import type { StatusEvent, StreamStatus } from "../../types";
import {
  defaultHistoryFilters,
  historyQuery,
  historyTime,
  sessionTime,
  minutesText,
  normalRate,
  type HistoryFilters,
  type HistoryItem,
  type HistoryResult,
} from "./model";

export function SessionHistoryPanel({
  tenantID,
  canEraseClosers = false,
}: {
  tenantID: string;
  canEraseClosers?: boolean;
}) {
  const [draft, setDraft] = useState(defaultHistoryFilters);
  const [filters, setFilters] = useState(draft);
  const [cursors, setCursors] = useState([""]);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<HistoryResult | null>(null);
  const [error, setError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [selected, setSelected] = useState<HistoryItem | null>(null);
  const [events, setEvents] = useState<StatusEvent[] | null>(null);
  const [timelineError, setTimelineError] = useState("");
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const reportTrigger = useRef<HTMLButtonElement | null>(null);
  const cursor = cursors[cursors.length - 1];
  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError("");
    setSelected(null);
    setEvents(null);
    if (!tenantID) {
      setError("Chọn không gian làm việc để xem lịch sử.");
      return;
    }
    void api
      .request<HistoryResult>(
        `/workspaces/${encodeURIComponent(tenantID)}/streams/history?${historyQuery(filters, cursor)}`,
        { signal: controller.signal },
      )
      .then((page) => {
        if (!controller.signal.aborted) setResult(page);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 400 && cursor)
          setError("Danh sách đã được cập nhật. Bấm “Làm mới lịch sử” để xem lại từ đầu.");
        else setError("Không tải được lịch sử. Kiểm tra quyền không gian làm việc và thử lại.");
      });
    return () => controller.abort();
  }, [tenantID, filters, cursor, reload]);
  useEffect(() => {
    setEvents(null);
    setTimelineError("");
    if (!selected) return;
    const controller = new AbortController();
    detailHeading.current?.focus();
    void api
      .request<StatusEvent[] | null>(
        `/workspaces/${encodeURIComponent(tenantID)}/streams/${encodeURIComponent(selected.id)}/events`,
        { signal: controller.signal },
      )
      .then((data) => {
        if (!controller.signal.aborted) setEvents(data ?? []);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
          setSelected(null);
          setResult(null);
          setError(
            "Bạn không còn quyền xem báo cáo trong không gian làm việc này. Chọn không gian làm việc khác hoặc đăng nhập lại.",
          );
        } else {
          setTimelineError("Chưa tải được dòng thời gian. Tóm tắt phiên vẫn có thể xem bên trên.");
        }
      });
    return () => controller.abort();
  }, [tenantID, selected]);
  function apply(event: FormEvent) {
    event.preventDefault();
    try {
      historyQuery(draft);
      setValidationError("");
      setCursors([""]);
      setFilters({ ...draft });
    } catch (cause) {
      setValidationError(cause instanceof Error ? cause.message : "Kiểm tra lại bộ lọc.");
    }
  }
  function saveReport() {
    if (!selected || events === null || timelineError) return;
    const report = {
      exported_at: new Date().toISOString(),
      workspace_id: tenantID,
      session: {
        id: selected.id,
        title: selected.title,
        status: selected.status,
        page_name: selected.page_name,
        started_at: selected.started_at,
        ended_at: selected.ended_at,
        duration_ms: selected.duration_ms,
        credit_used_ms: selected.credit_used_ms,
        recorded_start: selected.went_live,
        end_reason: selected.end_reason,
        end_reason_label: selected.end_reason_label,
      },
      timeline: events.map((event) => ({
        occurred_at: event.occurred_at,
        from_status: event.from_status,
        to_status: event.to_status,
      })),
      not_measured: ["viewers", "orders", "revenue", "answered_comments"],
      note: "Bản tóm tắt dữ liệu đã ghi nhận, không phải chứng nhận phát thành công trên Page hoặc bản sao lưu đầy đủ.",
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `livento-session-${selected.id.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 72)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const summary = result?.summary;
  // Only the timeline is paged here (the session list above has its own cursor pager); the JSON report
  // above still contains every event.
  const pagedEvents = usePaged(events ?? [], 25, selected?.id ?? "");
  return (
    <Panel title="Lịch sử và báo cáo live" icon={History}>
      <div className="session-history">
        <p>
          Xem thời lượng, phút live và kết quả đã được ghi nhận theo từng phiên. Ngày và giờ hiển
          thị theo giờ Việt Nam (UTC+7).
        </p>
        <form onSubmit={apply} className="session-history-filters">
          <label>
            Từ ngày
            <input
              type="date"
              required
              value={draft.from}
              onChange={(event) => setDraft({ ...draft, from: event.target.value })}
            />
          </label>
          <label>
            Đến ngày
            <input
              type="date"
              required
              value={draft.to}
              onChange={(event) => setDraft({ ...draft, to: event.target.value })}
            />
          </label>
          <label>
            Trạng thái
            <select
              value={draft.status}
              onChange={(event) => setDraft({ ...draft, status: event.target.value })}
            >
              <option value="">Tất cả</option>
              <option value="ended">Đã kết thúc</option>
              <option value="failed">Lỗi</option>
              <option value="canceled">Đã hủy</option>
              <option value="live">Đang trực tiếp</option>
            </select>
          </label>
          <button type="submit">Áp dụng bộ lọc</button>
          <button
            type="button"
            onClick={() => {
              setCursors([""]);
              setReload((value) => value + 1);
            }}
          >
            Làm mới lịch sử
          </button>
        </form>
        {validationError && <p role="alert">{validationError}</p>}
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          !result && <p role="status">Đang tải lịch sử live…</p>
        )}
        {summary && (
          <>
            <dl className="session-history-stats">
              <div>
                <dt>Số phiên</dt>
                <dd>{summary.sessions.toLocaleString("vi-VN")}</dd>
              </div>
              <div>
                <dt>Thời lượng đã ghi nhận</dt>
                <dd>{minutesText(summary.live_duration_ms)}</dd>
              </div>
              <div>
                <dt>Phút live đã ghi nhận</dt>
                <dd>{formatCredit(summary.credit_used_ms) + " phút"}</dd>
              </div>
              <div>
                <dt>Kết thúc bình thường</dt>
                <dd>{normalRate(summary.normal_end_rate)}</dd>
              </div>
            </dl>
            <p className="muted">
              Tổng theo toàn bộ khoảng ngày và bộ lọc, không chỉ trang hiện tại. Tỷ lệ tính trên các
              phiên đã kết thúc có bằng chứng kết quả, không gồm hủy trước khi phát.
            </p>
            {(summary.duration_unknown_sessions > 0 || summary.credit_unknown_sessions > 0) && (
              <p role="status">
                Chưa đủ dữ liệu: {summary.duration_unknown_sessions} phiên thiếu thời lượng,{" "}
                {summary.credit_unknown_sessions} phiên thiếu số phút. Các tổng trên chỉ gồm phần đã
                ghi nhận.
              </p>
            )}
          </>
        )}
        {result && (result.items ?? []).length === 0 && (
          <p>Chưa có phiên nào trong khoảng ngày và trạng thái đã chọn.</p>
        )}
        <ul className="session-history-list">
          {(result?.items ?? []).map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.title || "Phiên chưa đặt tên"}</strong>
                <p>
                  {(() => {
                    const time = sessionTime(item);
                    return `${time.label} ${historyTime(time.at)}`;
                  })()}{" "}
                  · {streamStatusLabel(item.status as StreamStatus)}
                </p>
                <p>
                  {item.page_name ?? "Chưa có dữ liệu Page"} · {minutesText(item.duration_ms)} ·
                  Phút live: {formatCredit(item.credit_used_ms) + " phút"}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Xem báo cáo ${item.title || item.id}`}
                onClick={(event) => {
                  reportTrigger.current = event.currentTarget;
                  setEvents(null);
                  setTimelineError("");
                  setSelected(item);
                }}
              >
                Xem báo cáo
              </button>
            </li>
          ))}
        </ul>
        {result && (
          <nav className="session-history-pagination" aria-label="Phân trang lịch sử">
            <button
              type="button"
              disabled={cursors.length === 1}
              onClick={() => setCursors((value) => value.slice(0, -1))}
            >
              Trang trước
            </button>
            <span>Trang {cursors.length}</span>
            <button
              type="button"
              disabled={!result.next_cursor || cursors.includes(result.next_cursor)}
              onClick={() => {
                if (result.next_cursor && !cursors.includes(result.next_cursor))
                  setCursors((value) => [...value, result.next_cursor!]);
              }}
            >
              Trang sau
            </button>
          </nav>
        )}
        {result?.next_cursor && cursors.includes(result.next_cursor) && (
          <p role="alert">Máy chủ trả lại trang đã xem. Hãy làm mới lịch sử để tiếp tục.</p>
        )}
        <p className="muted">
          Chưa có nguồn đo để thống kê người xem, doanh thu, đơn hàng và số bình luận đã trả lời
          trong báo cáo này.
        </p>
        {selected && (
          <section className="session-history-detail" aria-labelledby="session-report-title">
            <header>
              <h3 id="session-report-title" tabIndex={-1} ref={detailHeading}>
                Báo cáo: {selected.title || "Phiên chưa đặt tên"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setSelected(null);
                  reportTrigger.current?.focus();
                }}
              >
                Đóng báo cáo
              </button>
            </header>
            <p>
              Mã phiên: <code>{selected.id}</code>
            </p>
            <dl>
              <div>
                <dt>Bắt đầu</dt>
                <dd>
                  {selected.started_at ? historyTime(selected.started_at) : "Chưa bắt đầu phát"}
                </dd>
              </div>
              <div>
                <dt>{selected.went_live ? "Kết thúc" : sessionTime(selected).label}</dt>
                <dd>{historyTime(sessionTime(selected).at)}</dd>
              </div>
              <div>
                <dt>Thời lượng</dt>
                <dd>{minutesText(selected.duration_ms)}</dd>
              </div>
              <div>
                <dt>Phút live</dt>
                <dd>{formatCredit(selected.credit_used_ms) + " phút"}</dd>
              </div>
              <div>
                <dt>Kết quả</dt>
                <dd>{selected.end_reason_label || "Chưa có dữ liệu"}</dd>
              </div>
            </dl>
            <p>
              {selected.went_live
                ? "Đã ghi nhận thời điểm bắt đầu phiên."
                : "Chưa ghi nhận bắt đầu phát live."}{" "}
              Thông tin này chưa xác nhận việc phát thành công trên Page.
            </p>
            {selected.next_step && <p>{selected.next_step}</p>}
            <OrderTrackingBlock
              tenantID={tenantID}
              sessionID={selected.id}
              poll={selected.status === "live" || selected.status === "paused"}
              canErase={canEraseClosers}
            />
            <h4>Dòng thời gian trạng thái</h4>
            {timelineError ? (
              <div>
                <p role="alert">{timelineError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setEvents(null);
                    setTimelineError("");
                    setSelected({ ...selected });
                  }}
                >
                  Thử tải lại dòng thời gian
                </button>
              </div>
            ) : events === null ? (
              <p role="status">Đang tải dòng thời gian…</p>
            ) : events.length === 0 ? (
              <p>Chưa có sự kiện trạng thái được ghi nhận.</p>
            ) : (
              <>
                <ol start={pagedEvents.offset + 1}>
                  {pagedEvents.rows.map((event) => (
                    <li key={event.id}>
                      <time>{historyTime(event.occurred_at)}</time> —{" "}
                      {streamStatusLabel(event.to_status)}
                    </li>
                  ))}
                </ol>
                {pagedEvents.pager}
              </>
            )}
            <button
              type="button"
              disabled={events === null || !!timelineError}
              onClick={saveReport}
            >
              Tải báo cáo JSON
            </button>
          </section>
        )}
      </div>
    </Panel>
  );
}
