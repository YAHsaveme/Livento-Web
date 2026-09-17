import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "../../api";
import { ActionButton } from "../../components/common";
import type { TikTokWebhookActivity } from "./types";

function activityTime(value?: string) {
  if (!value) return "Chưa có";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Chưa xác định" : date.toLocaleString("vi-VN");
}

export function TikTokWebhookActivityPanel({
  tenantID,
  connectionID,
  initialActivity,
}: {
  tenantID: string;
  connectionID: string;
  initialActivity?: TikTokWebhookActivity;
}) {
  const [open, setOpen] = useState(false);
  const [activity, setActivity] = useState(initialActivity);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    setActivity(initialActivity);
  }, [initialActivity]);
  useEffect(() => {
    if (!open) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      if (document.visibilityState === "hidden") {
        timer = setTimeout(() => void refresh(), 30000);
        return;
      }
      setLoading(true);
      try {
        const result = await api.getTikTokReadiness(tenantID, connectionID);
        if (!active) return;
        if (!result.webhook_activity) throw new Error("Activity unavailable");
        setActivity(result.webhook_activity);
        setError("");
      } catch {
        if (active)
          setError("Chưa tải được cập nhật mới nhất. Dữ liệu đang hiển thị có thể đã cũ.");
      } finally {
        if (active) {
          setLoading(false);
          timer = setTimeout(() => void refresh(), 30000);
        }
      }
    }
    void refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tenantID, connectionID, open, version]);
  return (
    <details
      className="tiktok-publishing__activity"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>Cập nhật tự động từ TikTok</summary>
      {open && (
        <div>
          <p>
            LIVENTO lưu và xử lý các thông báo TikTok gửi cho tài khoản này. Trạng thái được làm mới
            khi bạn mở phần này.
          </p>
          {error && (
            <p role="alert" className="tiktok-publishing__error">
              {error}
            </p>
          )}
          {activity ? (
            <>
              {activity.received_count === 0 ? (
                <p>Chưa ghi nhận thông báo nào cho tài khoản này.</p>
              ) : (
                <dl>
                  <div>
                    <dt>Thông báo đã ghi nhận</dt>
                    <dd>{activity.received_count.toLocaleString("vi-VN")}</dd>
                  </div>
                  <div>
                    <dt>Chờ xử lý</dt>
                    <dd>{activity.pending_count.toLocaleString("vi-VN")}</dd>
                  </div>
                  <div>
                    <dt>Đang xử lý</dt>
                    <dd>{activity.processing_count.toLocaleString("vi-VN")}</dd>
                  </div>
                  <div>
                    <dt>Chưa xử lý thành công</dt>
                    <dd>{activity.failed_count.toLocaleString("vi-VN")}</dd>
                  </div>
                  <div>
                    <dt>Nhận gần nhất</dt>
                    <dd>{activityTime(activity.last_received_at)}</dd>
                  </div>
                  <div>
                    <dt>Xử lý gần nhất</dt>
                    <dd>{activityTime(activity.last_processed_at)}</dd>
                  </div>
                </dl>
              )}
              {activity.failed_count > 0 && (
                <p>
                  Hệ thống thử lại các lỗi tạm thời. Nếu số thông báo chưa xử lý thành công không
                  giảm, hãy liên hệ đội hỗ trợ LIVENTO để kiểm tra.
                </p>
              )}
            </>
          ) : (
            <p>
              {loading ? "Đang tải trạng thái cập nhật…" : "Chưa có dữ liệu trạng thái cập nhật."}
            </p>
          )}
          <ActionButton
            icon={RefreshCw}
            label="Làm mới cập nhật TikTok"
            busy={loading}
            variant="secondary"
            onClick={() => setVersion((value) => value + 1)}
          />
        </div>
      )}
    </details>
  );
}
