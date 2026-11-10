import { creditNotificationCopy } from "./model";
import { useEffect, useRef, useState } from "react";
import { Bell, Check, X } from "lucide-react";
import type { InboxAction, InboxPage, InboxReadResult } from "@livento/web-contract";
import { api } from "../../api";
import { ApiError } from "../../api/errors";
import { badgeText, inboxPage, notificationTime } from "./model";

const actionLabels = {
  billing: "Xem thanh toán",
  usage: "Xem số dư",
  history: "Xem lịch sử live",
  connections: "Kiểm tra kết nối",
};
export function NotificationInbox({
  tenantID,
  onNavigate,
}: {
  tenantID: string;
  onNavigate: (action: InboxAction) => void;
}) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<InboxPage | null>(null);
  const [cursors, setCursors] = useState([""]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [marking, setMarking] = useState<Set<string>>(new Set());
  const [revision, setRevision] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null),
    heading = useRef<HTMLHeadingElement>(null),
    shell = useRef<HTMLDivElement>(null);
  const requestVersion = useRef(0);
  const reads = useRef(new Map<string, AbortController>());
  const listing = useRef<AbortController | null>(null);
  function denyAccess() {
    requestVersion.current++;
    listing.current?.abort();
    for (const controller of reads.current.values()) controller.abort();
    reads.current.clear();
    setMarking(new Set());
    setBusy(false);
    setPage(null);
    setNotice("");
    setError("Bạn không còn quyền xem thông báo trong không gian làm việc này.");
  }
  const cursor = cursors.at(-1) || "";
  function refresh() {
    requestVersion.current++;
    setRevision((value) => value + 1);
  }
  function close(restore = true) {
    setOpen(false);
    if (restore) trigger.current?.focus();
  }
  useEffect(() => {
    const allReads = reads.current;
    return () => {
      requestVersion.current++;
      for (const controller of allReads.values()) controller.abort();
      allReads.clear();
    };
  }, []);
  useEffect(() => {
    if (!tenantID) return;
    const controller = new AbortController();
    listing.current = controller;
    const version = ++requestVersion.current;
    setBusy(true);
    setError("");
    void api
      .request<unknown>(
        `/workspaces/${encodeURIComponent(tenantID)}/notifications/?limit=25${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
        { signal: controller.signal },
      )
      .then(inboxPage)
      .then((data) => {
        if (!controller.signal.aborted && version === requestVersion.current) setPage(data);
      })
      .catch((cause) => {
        if (controller.signal.aborted || version !== requestVersion.current) return;
        if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
          denyAccess();
        } else if (cause instanceof ApiError && cause.code === "INBOX_DISABLED") {
          setPage(null);
          setError("Thông báo trong ứng dụng chưa được bật.");
        } else
          setError("Chưa tải được thông báo. Dữ liệu đang hiển thị có thể đã cũ. Hãy thử lại.");
      })
      .finally(() => {
        if (!controller.signal.aborted && version === requestVersion.current) setBusy(false);
      });
    return () => controller.abort();
  }, [tenantID, cursor, revision]);
  useEffect(() => {
    const tick = () => {
      if (!document.hidden) refresh();
    };
    const timer = setInterval(tick, 60000);
    const visible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    heading.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    const pointer = (event: PointerEvent) => {
      if (!shell.current?.contains(event.target as Node)) close(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", pointer);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", pointer);
    };
  }, [open]);
  async function markRead(id: string) {
    if (reads.current.has(id)) return;
    const controller = new AbortController();
    reads.current.set(id, controller);
    setMarking(new Set(reads.current.keys()));
    requestVersion.current++;
    setNotice("");
    try {
      const receipt = await api.request<InboxReadResult>(
        `/workspaces/${encodeURIComponent(tenantID)}/notifications/${encodeURIComponent(id)}/read`,
        { method: "PUT", signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      if (receipt.id !== id || !Number.isFinite(Date.parse(receipt.read_at)))
        throw new Error("Invalid read acknowledgement");
      // Refetch authoritative state; old poll responses cannot undo a newer read.
      refresh();
    } catch (cause) {
      if (controller.signal.aborted) return;
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
        denyAccess();
      } else {
        setNotice(
          "Chưa đánh dấu được thông báo. Không có thay đổi nào được xác nhận trên màn hình.",
        );
        refresh();
      }
    } finally {
      reads.current.delete(id);
      if (!controller.signal.aborted) setMarking(new Set(reads.current.keys()));
    }
  }
  const count = page?.unread_count ?? null;
  return (
    <div className="notification-inbox" ref={shell}>
      <button
        ref={trigger}
        className="icon-action notification-trigger"
        type="button"
        aria-label={
          count === null ? "Thông báo, chưa tải được số chưa đọc" : `Thông báo, ${count} chưa đọc`
        }
        aria-expanded={open}
        aria-controls="workspace-notification-inbox"
        onClick={() => {
          setOpen((value) => !value);
          if (!open) refresh();
        }}
      >
        <Bell size={18} aria-hidden="true" />
        {badgeText(count) && (
          <span className="notification-badge" aria-hidden="true">
            {badgeText(count)}
          </span>
        )}
      </button>
      {open && (
        <section
          className="notification-dialog"
          id="workspace-notification-inbox"
          role="dialog"
          aria-labelledby="notification-heading"
        >
          <header>
            <h2 id="notification-heading" tabIndex={-1} ref={heading}>
              Thông báo không gian làm việc
            </h2>
            <button type="button" onClick={() => close()} aria-label="Đóng thông báo">
              <X size={18} />
            </button>
          </header>
          <p className="notification-caption">
            Chỉ thông báo của bạn trong không gian làm việc hiện tại. Mở bảng không tự đánh dấu đã
            đọc.
          </p>
          {error && (
            <div role="alert">
              <p>{error}</p>
              <button type="button" onClick={refresh}>
                Thử tải lại thông báo
              </button>
            </div>
          )}
          {busy && <p role="status">Đang cập nhật thông báo…</p>}
          {notice && <p role="status">{notice}</p>}
          {page && page.items.length === 0 && !busy && !error && (
            <p>Bạn chưa có thông báo trong không gian làm việc này.</p>
          )}
          <ul>
            {page?.items.map((item) => (
              <li
                key={item.id}
                className={`${item.severity} ${item.read_at ? "is-read" : "is-unread"}`}
              >
                <div className="notification-item-heading">
                  <strong>{creditNotificationCopy(item).title}</strong>
                  {!item.read_at && <span className="notification-unread-label">Chưa đọc</span>}
                </div>
                <p>{creditNotificationCopy(item).body}</p>
                <time dateTime={item.created_at}>{notificationTime(item.created_at)}</time>
                <div className="notification-item-actions">
                  <button
                    type="button"
                    disabled={
                      item.action.kind === "history" &&
                      import.meta.env.VITE_SESSION_HISTORY_ENABLED !== "true"
                    }
                    onClick={() => {
                      onNavigate(item.action);
                      close();
                    }}
                  >
                    {actionLabels[item.action.kind]}
                  </button>
                  {!item.read_at && (
                    <button
                      type="button"
                      disabled={marking.has(item.id)}
                      onClick={() => void markRead(item.id)}
                      aria-label={`Đánh dấu đã đọc: ${creditNotificationCopy(item).title}`}
                    >
                      <Check size={16} aria-hidden="true" />
                      {marking.has(item.id) ? "Đang lưu…" : "Đã đọc"}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {page && (
            <nav aria-label="Phân trang thông báo">
              <button
                type="button"
                disabled={busy || cursors.length === 1}
                onClick={() => {
                  setPage(null);
                  setCursors((value) => value.slice(0, -1));
                }}
              >
                Trang trước
              </button>
              <span>Trang {cursors.length}</span>
              <button
                type="button"
                disabled={busy || !page.next_cursor || cursors.includes(page.next_cursor)}
                onClick={() => {
                  if (page.next_cursor && !cursors.includes(page.next_cursor)) {
                    setPage(null);
                    setCursors((value) => [...value, page.next_cursor]);
                  }
                }}
              >
                Trang sau
              </button>
            </nav>
          )}
          {page?.next_cursor && cursors.includes(page.next_cursor) && (
            <p role="alert">Máy chủ trả trang đã xem. Hãy tải lại từ trang đầu.</p>
          )}
          <button
            type="button"
            className="notification-refresh"
            onClick={() => {
              setCursors([""]);
              refresh();
            }}
          >
            Làm mới từ trang đầu
          </button>
        </section>
      )}
    </div>
  );
}
