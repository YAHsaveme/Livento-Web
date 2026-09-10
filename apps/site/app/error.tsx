"use client";

import { RefreshCw } from "lucide-react";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="shell-state" role="alert">
      <span>LIVENTO cần tải lại</span>
      <h1>Giao diện chưa thể hoàn tất yêu cầu.</h1>
      <p>Dữ liệu của bạn không bị thay đổi. Hãy thử tải lại bề mặt hiện tại.</p>
      <button className="button button-primary" type="button" onClick={reset}>
        <RefreshCw size={18} aria-hidden="true" /> Thử lại
      </button>
    </main>
  );
}
