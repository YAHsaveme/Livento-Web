import { useEffect, useState } from "react";

// The avatar session is prepared for a limited time (server LEMONSLICE_MAX_SESSION_S, 25 min). Going
// live after it runs out fails, so the person is told how long is left while they review the script.
const WINDOW_MS = 25 * 60 * 1000;

export function PreparationWindowNotice({ startedAt }: { startedAt?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const start = startedAt ? Date.parse(startedAt) : NaN;
  if (Number.isNaN(start)) return null;
  const left = Math.max(0, start + WINDOW_MS - now);
  const minutes = Math.ceil(left / 60_000);
  return (
    <p className="merchant-script-next" role="status">
      {left > 0
        ? `Phiên chuẩn bị đang chạy. Bạn còn khoảng ${minutes} phút để duyệt kịch bản và bấm “Phát trực tiếp”; quá thời gian này phiên có thể không phát được.`
        : "Đã quá thời gian giữ phiên chuẩn bị. Nếu không phát được, hãy tạo bản chỉnh sửa của phiên này (trong danh sách phiên) và chuẩn bị lại."}
    </p>
  );
}
