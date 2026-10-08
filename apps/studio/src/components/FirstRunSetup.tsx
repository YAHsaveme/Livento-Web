import { useState } from "react";

const steps = ["Tạo KOL AI", "Kết nối kênh bán", "Tạo phiên livestream"];

// Shown instead of the Studio shell while a workspace has no KOL AI yet: one decision per screen,
// and the next steps are named so the person knows what follows.
export function FirstRunSetup({
  busy,
  canCreate,
  error,
  onStart,
}: {
  busy: boolean;
  canCreate: boolean;
  error: string;
  onStart: (name: string, description: string) => void;
}) {
  const [name, setName] = useState("Trúc Ly");
  const [description, setDescription] = useState("KOL AI bán hàng livestream");
  return (
    <div className="studio-gate studio-gate-onboarding">
      <a className="studio-gate-brand" href="/">
        LIVENTO
      </a>
      <section aria-labelledby="first-run-title">
        <ol className="studio-gate-steps" aria-label="Các bước thiết lập">
          {steps.map((label, index) => (
            <li key={label} aria-current={index === 0 ? "step" : undefined}>
              <b>{index + 1}</b>
              {label}
            </li>
          ))}
        </ol>
        <h1 id="first-run-title">Tạo KOL AI đầu tiên của bạn</h1>
        {canCreate ? (
          <>
            <p>
              KOL AI là người dẫn livestream bán hàng thay bạn. Tạo một người dẫn để mở Studio, sau
              đó kết nối kênh bán và bắt đầu phiên đầu tiên. Bạn có thể đổi tên và giọng bất kỳ lúc
              nào.
            </p>
            <form
              className="studio-gate-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (name.trim().length >= 2 && !busy) onStart(name.trim(), description.trim());
              }}
            >
              <label>
                Tên KOL AI
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={120}
                  required
                />
              </label>
              <label>
                Mô tả ngắn
                <input
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={500}
                />
              </label>
              {error && (
                <p className="studio-gate-error" role="alert">
                  {error}
                </p>
              )}
              <div>
                <button
                  type="submit"
                  className="studio-gate-primary"
                  disabled={busy || name.trim().length < 2}
                >
                  {busy ? "Đang tạo…" : "Tạo KOL AI"}
                </button>
                <a href="/">Về trang chủ</a>
              </div>
            </form>
          </>
        ) : (
          <>
            <p>
              Workspace này chưa có KOL AI. Chỉ chủ sở hữu hoặc quản trị viên mới tạo được. Hãy nhờ
              họ thiết lập, hoặc đăng nhập bằng tài khoản có quyền đó.
            </p>
            <div>
              <a href="/">Về trang chủ</a>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
