import { useState } from "react";
import { CloudOff, Download, RefreshCw, X } from "lucide-react";
import { applyPWAUpdate, dismissPWAOfflineReady, usePWAUpdate } from "./updateStore";
import { usePWAInstall } from "./installStore";

export function PWAStatusNotice() {
  const install = usePWAInstall();
  const update = usePWAUpdate();
  // "Để sau": the update banner is a fixed overlay, so it must be dismissible for this visit.
  const [updateDismissed, setUpdateDismissed] = useState(false);

  if (!install.online) {
    return (
      <aside className="pwa-status-notice is-offline" role="status" aria-live="polite">
        <CloudOff size={19} aria-hidden="true" />
        <span>
          <strong>Đang ngoại tuyến</strong>
          <small>
            Bạn có thể xem giao diện đã tải. Thao tác thay đổi sẽ hoạt động lại khi có mạng.
          </small>
        </span>
      </aside>
    );
  }

  if (update.updateAvailable && !updateDismissed) {
    return (
      <aside className="pwa-status-notice" role="status" aria-live="polite">
        <RefreshCw size={19} aria-hidden="true" />
        <span>
          <strong>Phiên bản LIVENTO mới đã sẵn sàng</strong>
          <small>Cập nhật khi bạn đã lưu xong thay đổi trong Studio.</small>
        </span>
        <div className="pwa-status-actions">
          <button type="button" onClick={() => void applyPWAUpdate()} disabled={update.updating}>
            {update.updating ? "Đang cập nhật" : "Cập nhật"}
          </button>
          <button
            type="button"
            className="is-icon"
            onClick={() => setUpdateDismissed(true)}
            aria-label="Để sau"
          >
            <X size={17} />
          </button>
        </div>
      </aside>
    );
  }

  if (update.offlineReady) {
    return (
      <aside className="pwa-status-notice" role="status" aria-live="polite">
        <Download size={19} aria-hidden="true" />
        <span>
          <strong>LIVENTO đã sẵn sàng trên thiết bị</strong>
          <small>Giao diện chính có thể mở lại khi mạng chập chờn.</small>
        </span>
        <button
          type="button"
          className="is-icon"
          onClick={dismissPWAOfflineReady}
          aria-label="Đóng thông báo"
        >
          <X size={17} />
        </button>
      </aside>
    );
  }

  return null;
}
