import { useEffect, useRef } from "react";

// Attempt once per mount, including StrictMode effect replay. Errors require an explicit retry.
export function FirstRunSetup({
  busy,
  canCreate,
  error,
  onStart,
}: {
  busy: boolean;
  canCreate: boolean;
  error: string;
  onStart: () => void;
}) {
  const attempted = useRef(false);
  useEffect(() => {
    if (!canCreate || attempted.current) return;
    attempted.current = true;
    onStart();
  }, [canCreate, onStart]);

  return (
    <div className="studio-gate studio-gate-onboarding">
      <a className="studio-gate-brand" href="/">
        LIVENTO
      </a>
      <section aria-labelledby="first-run-title" aria-busy={canCreate && busy}>
        <h1 id="first-run-title">
          {canCreate
            ? error
              ? "Chưa thể chuẩn bị không gian làm việc"
              : "Đang chuẩn bị không gian làm việc của bạn…"
            : "Không gian làm việc chưa sẵn sàng"}
        </h1>
        {canCreate ? (
          error ? (
            <>
              <p className="studio-gate-error" role="alert">
                {error}
              </p>
              <button className="studio-gate-primary" disabled={busy} onClick={onStart}>
                Thử lại
              </button>
            </>
          ) : (
            <p role="status">Vui lòng chờ một chút. Tiếp theo, bạn sẽ kết nối kênh bán.</p>
          )
        ) : (
          <>
            <p>
              Không gian làm việc này chưa có người dẫn AI. Chỉ chủ sở hữu hoặc quản trị viên mới
              tạo được. Hãy nhờ họ thiết lập, hoặc đăng nhập bằng tài khoản có quyền đó.
            </p>
            <a href="/">Về trang chủ</a>
          </>
        )}
      </section>
    </div>
  );
}
