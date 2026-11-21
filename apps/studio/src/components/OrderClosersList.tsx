import { useState } from "react";
import {
  CLOSERS_RETENTION_NOTE,
  CLOSERS_ROWS_NOTE,
  CLOSERS_VIDEO_TIME_NOTE,
  canEraseCloser,
  closerName,
  closersSummaryText,
  closersTruncatedText,
  videoClock,
} from "../features/order-tracking/adapter";
import { useOrderClosers } from "../features/order-tracking/useOrderClosers";
import type { OrderCloser } from "../features/order-tracking/types";

const clock = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
      });
};

const errorText: Record<string, string> = {
  forbidden: "Bạn không có quyền xem danh sách người chốt.",
  not_found: "Không tìm thấy phiên để đọc danh sách người chốt.",
  expired: "Danh sách người chốt của phiên này đã hết hạn lưu (90 ngày).",
  disabled: "Chưa bật xem danh sách người chốt.",
  unavailable: "Chưa tải được danh sách người chốt.",
};

type Pending = { kind: "one"; closer: OrderCloser } | { kind: "all" } | null;

// "Ai đã chốt": rendered inside the "Chốt qua comment" panel, so it shares that panel's
// availability. Personal data stays in the DOM only; no log or error text carries it.
export function OrderClosersList(props: {
  tenantID: string;
  sessionID: string;
  poll: boolean;
  canErase: boolean;
}) {
  const { tenantID, sessionID, poll, canErase } = props;
  const c = useOrderClosers({ tenantID, sessionID, poll, enabled: true });
  const [pending, setPending] = useState<Pending>(null);
  const data = c.data;

  const confirm = async () => {
    const p = pending;
    setPending(null);
    if (p) await c.remove(p.kind === "one" ? (p.closer.author_id ?? undefined) : undefined);
  };

  return (
    <section className="order-closers" aria-label="Ai đã chốt" data-testid="order-closers">
      <h4>Ai đã chốt</h4>
      {c.loading && !data && <p role="status">Đang tải danh sách người chốt…</p>}
      {c.error && !data && (
        <p role="alert">
          {errorText[c.error]}
          {c.error === "unavailable" && (
            <button type="button" onClick={c.reload}>
              Thử lại
            </button>
          )}
        </p>
      )}
      {data && (
        <>
          <p className="order-closers-summary">{closersSummaryText(data.summary)}</p>
          <p className="order-tracking-note">{CLOSERS_ROWS_NOTE}</p>
          {data.closers.some((row) => row.video_offset_seconds !== null) && (
            <p className="order-tracking-note">{CLOSERS_VIDEO_TIME_NOTE}</p>
          )}
          {c.error && (
            <p className="order-tracking-note" role="status">
              Chưa cập nhật được danh sách.{" "}
              <button type="button" onClick={c.reload}>
                Thử lại
              </button>
            </p>
          )}
          {data.closers.length === 0 ? (
            <p className="order-tracking-note">Chưa có ai chốt</p>
          ) : (
            <ul className="order-closers-list">
              {data.closers.map((row) => (
                <li key={row.id} data-hidden={row.author_hidden ? "true" : "false"}>
                  <span className="order-closers-name">{closerName(row)}</span>
                  <span className="order-closers-product">
                    {row.code} · {row.product_name || "Sản phẩm"}
                  </span>
                  <span className="order-closers-qty">SL {row.quantity}</span>
                  <time dateTime={row.closed_at}>{clock(row.closed_at)}</time>
                  {row.video_offset_seconds !== null && (
                    <span className="order-closers-video">
                      Trong video {videoClock(row.video_offset_seconds)}
                    </span>
                  )}
                  {row.comment_text && <q className="order-closers-text">{row.comment_text}</q>}
                  <span className="order-closers-actions">
                    {row.comment_url && (
                      <a href={row.comment_url} target="_blank" rel="noopener noreferrer">
                        Mở bình luận
                      </a>
                    )}
                    {row.profile_url && !row.author_hidden && (
                      <a href={row.profile_url} target="_blank" rel="noopener noreferrer">
                        Thử mở trang cá nhân
                      </a>
                    )}
                    {canErase && canEraseCloser(row) && (
                      <button
                        type="button"
                        disabled={c.erase === "busy"}
                        onClick={() => setPending({ kind: "one", closer: row })}
                      >
                        Xóa dữ liệu người này
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {data.truncated && (
            <p className="order-tracking-note">{closersTruncatedText(data.closers.length)}</p>
          )}
          <p className="order-tracking-note">{CLOSERS_RETENTION_NOTE}</p>
          {canErase && data.closers.length > 0 && (
            <button
              type="button"
              disabled={c.erase === "busy"}
              onClick={() => setPending({ kind: "all" })}
            >
              Xóa toàn bộ danh sách
            </button>
          )}
          {c.erase === "failed" && <p role="alert">Chưa xóa được. Hãy thử lại.</p>}
        </>
      )}
      {pending && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Xác nhận xóa"
          className="order-closers-confirm"
        >
          <p>
            {pending.kind === "one"
              ? "Xóa tên và liên kết của người này khỏi phiên? Số liệu tổng vẫn giữ."
              : "Xóa tên và liên kết của tất cả người chốt trong phiên? Số liệu tổng vẫn giữ."}{" "}
            Không thể hoàn tác.
          </p>
          <button type="button" onClick={() => void confirm()}>
            Xóa
          </button>
          <button type="button" onClick={() => setPending(null)}>
            Hủy
          </button>
        </div>
      )}
    </section>
  );
}
