import { useEffect, useState } from "react";

// The avatar session is prepared for a limited time (server LEMONSLICE_MAX_SESSION_S, 25 min). Going
// live after it runs out fails, so the person is told how long is left while they review the script.
const WINDOW_MS = 25 * 60 * 1000;

// Script-first: the avatar is connected last, and a ready session that does not go live within
// `windowMinutes` (10) is stopped by the Runtime. `connected` switches the wording to that step.
export function PreparationWindowNotice({
  startedAt,
  windowMinutes,
  connected = false,
}: {
  startedAt?: string;
  windowMinutes?: number;
  connected?: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const start = startedAt ? Date.parse(startedAt) : NaN;
  if (Number.isNaN(start)) return null;
  const windowMs = windowMinutes ? windowMinutes * 60 * 1000 : WINDOW_MS;
  const left = Math.max(0, start + windowMs - now);
  const minutes = Math.ceil(left / 60_000);
  const running = connected
    ? `Avatar đã kết nối. Bạn còn khoảng ${minutes} phút để bấm “Phát trực tiếp”; quá ${windowMinutes ?? 25} phút không lên sóng, phiên chuẩn bị sẽ tự dừng và bạn phải kết nối lại.`
    : `Phiên chuẩn bị đang chạy. Bạn còn khoảng ${minutes} phút để duyệt kịch bản và bấm “Phát trực tiếp”; quá thời gian này phiên có thể không phát được.`;
  return (
    <p className="merchant-script-next" role="status">
      {left > 0
        ? running
        : "Đã quá thời gian giữ phiên chuẩn bị. Nếu không phát được, hãy tạo bản chỉnh sửa của phiên này (trong danh sách phiên) và chuẩn bị lại."}
    </p>
  );
}
