import { useEffect, useRef } from "react";

export function ActionToast({
  message,
  error,
  onClose,
  onRetry,
}: {
  message: string;
  error: boolean;
  onClose(): void;
  onRetry?: () => void;
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!message || error) return;
    const timer = window.setTimeout(() => closeRef.current(), 5000);
    return () => window.clearTimeout(timer);
  }, [message, error]);
  if (!message) return null;
  return (
    <aside className="action-toast" role={error ? "alert" : "status"}>
      <span>{message}</span>
      {error && onRetry && (
        <button type="button" onClick={onRetry}>
          Thử lại
        </button>
      )}
      <button type="button" onClick={onClose}>
        Đóng
      </button>
    </aside>
  );
}
