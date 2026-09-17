import { useEffect, useRef, useState } from "react";
import { api } from "../../api";
import { postStatusLabel } from "./posting-rules";
import type { TikTokPublication } from "./types";

export function TikTokPublicationHistory({
  tenantID,
  connectionID,
  canOperate,
}: {
  tenantID: string;
  connectionID: string;
  canOperate: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<TikTokPublication[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const alive = useRef(true);
  const loading = useRef(false);
  const initialized = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      if (!active) return;
      if (document.hidden || loading.current) {
        timer = setTimeout(() => void load(), 30000);
        return;
      }
      loading.current = true;
      setBusy(true);
      try {
        const page = await api.getTikTokPublications(tenantID, connectionID);
        if (active) {
          setItems((current) => [
            ...page.items,
            ...current.filter((item) => !page.items.some((fresh) => fresh.id === item.id)),
          ]);
          if (!initialized.current) {
            setCursor(page.next_cursor);
            initialized.current = true;
          }
          setError("");
        }
      } catch {
        if (active) setError("Chưa tải được lịch sử xuất bản. Hãy thử lại.");
      } finally {
        loading.current = false;
        if (active) setBusy(false);
      }
      if (active) timer = setTimeout(() => void load(), 30000);
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tenantID, connectionID, open, version]);

  async function loadMore() {
    if (!cursor || loading.current) return;
    loading.current = true;
    setBusy(true);
    try {
      const page = await api.getTikTokPublications(tenantID, connectionID, cursor);
      if (alive.current) {
        setItems((current) => [
          ...current,
          ...page.items.filter((item) => !current.some((old) => old.id === item.id)),
        ]);
        setCursor(page.next_cursor);
        setError("");
      }
    } catch {
      if (alive.current) setError("Chưa tải được các bài đăng trước. Hãy thử lại.");
    } finally {
      loading.current = false;
      if (alive.current) setBusy(false);
    }
  }

  async function refresh(item: TikTokPublication) {
    if (!canOperate || !item.publish_id || loading.current) return;
    loading.current = true;
    setBusy(true);
    try {
      const status = await api.getTikTokPostStatus(tenantID, connectionID, item.publish_id);
      if (alive.current) {
        setItems((current) =>
          current.map((old) =>
            old.id === item.id
              ? {
                  ...old,
                  ...status,
                  automatic_check_expired:
                    old.automatic_check_expired &&
                    status.status !== "FAILED" &&
                    (status.status !== "PUBLISH_COMPLETE" ||
                      (old.privacy_level === "PUBLIC_TO_EVERYONE" &&
                        !status.publicaly_available_post_id?.length)),
                }
              : old,
          ),
        );
        setError("");
      }
    } catch {
      if (alive.current)
        setError(
          "Chưa cập nhật được từ TikTok. Lịch sử đã lưu vẫn được giữ; không cần gửi lại video.",
        );
    } finally {
      loading.current = false;
      if (alive.current) setBusy(false);
    }
  }

  return (
    <details
      className="tiktok-publication-history"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>Lịch sử xuất bản trên tài khoản này</summary>
      {open && (
        <div className="tiktok-publication-history__body">
          <p>
            Lịch sử được lưu tại Livento và dùng chung giữa các thiết bị. Khi TikTok gửi kết quả
            xuất bản, Livento tự cập nhật tại đây. Bài đăng tạo trước khi tính năng này được bật có
            thể chưa xuất hiện.
          </p>
          <button
            type="button"
            className="action-button secondary"
            disabled={busy}
            onClick={() => setVersion((value) => value + 1)}
          >
            Làm mới lịch sử
          </button>
          {error && <p role="alert">{error}</p>}
          {busy && <p role="status">Đang tải lịch sử…</p>}
          {!busy && !error && items.length === 0 && <p>Chưa có yêu cầu xuất bản được lưu.</p>}
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <strong>{item.caption || "Video không có chú thích"}</strong>
                <p>{postStatusLabel(item.status)}</p>
                <time dateTime={item.created_at}>
                  {new Date(item.created_at).toLocaleString("vi-VN")}
                </time>
                {item.last_status_checked_at && (
                  <p>
                    Lần kiểm tra gần nhất từ TikTok:{" "}
                    <time dateTime={item.last_status_checked_at}>
                      {new Date(item.last_status_checked_at).toLocaleString("vi-VN")}
                    </time>
                  </p>
                )}
                {item.automatic_check_expired && (
                  <p>
                    Yêu cầu này đã quá cửa sổ kiểm tra tự động 72 giờ. Livento vẫn tiếp nhận thông
                    báo mới từ TikTok.{" "}
                    {canOperate
                      ? "Hãy kiểm tra trên TikTok hoặc cập nhật trạng thái tại đây trước khi đăng lại."
                      : "Hãy nhờ người quản lý kiểm tra trên TikTok trước khi đăng lại."}
                  </p>
                )}
                {item.status === "OUTCOME_UNKNOWN" && (
                  <p>
                    Livento chưa xác định TikTok đã nhận yêu cầu hay chưa. Hãy kiểm tra tài khoản
                    TikTok trước khi tạo yêu cầu khác.
                  </p>
                )}
                {item.status === "FAILED" && (
                  <p>
                    TikTok chưa thể đăng nội dung này. Kiểm tra quyền tài khoản và nội dung trước
                    khi soạn lại.
                  </p>
                )}
                {item.publicaly_available_post_id?.length ? (
                  <p>Mã bài đăng công khai: {item.publicaly_available_post_id.join(", ")}</p>
                ) : null}
                {canOperate && item.publish_id && (
                  <button
                    type="button"
                    className="action-button secondary"
                    disabled={busy}
                    onClick={() => void refresh(item)}
                  >
                    Cập nhật từ TikTok
                  </button>
                )}
              </li>
            ))}
          </ul>
          {cursor && (
            <button
              type="button"
              className="action-button secondary"
              disabled={busy}
              onClick={() => void loadMore()}
            >
              Tải thêm
            </button>
          )}
        </div>
      )}
    </details>
  );
}
