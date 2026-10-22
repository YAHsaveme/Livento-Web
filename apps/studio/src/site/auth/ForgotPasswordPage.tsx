import { useRef, useState, type FormEvent } from "react";
import { api } from "../../api";
import { AuthShell } from "./AuthShell";
import { PasswordField } from "./PasswordField";
import {
  readableAuthError,
  validateEmail,
  resetFailureMessage,
  validateResetForm,
} from "@livento/web-contract";
import { useDocumentTitle } from "../useDocumentTitle";

export function ForgotPasswordPage() {
  useDocumentTitle("Khôi phục mật khẩu LIVENTO");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [stage, setStage] = useState<"request" | "reset" | "done">("request");
  function isRateLimited(e: unknown) {
    return e instanceof Error && "status" in e && Number(e.status) === 429;
  }
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const lock = useRef(false);
  async function act(
    task: () => Promise<void>,
    mapError: (e: unknown) => string = readableAuthError,
  ) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await task();
    } catch (e) {
      setError(mapError(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function send() {
    if (!validateEmail(email)) {
      setError("Vui lòng nhập địa chỉ email hợp lệ.");
      return;
    }
    await act(
      async () => {
        await api.requestPasswordReset(email.trim());
        setStage("reset");
        setMessage(
          "Nếu email tồn tại, mã xác nhận sẽ được gửi tới hộp thư của bạn. Mã có hiệu lực trong 5 phút.",
        );
      },
      (e) => (isRateLimited(e) ? resetFailureMessage(e) : readableAuthError(e)),
    );
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (stage === "request") {
      await send();
      return;
    }
    const invalid = validateResetForm({ code, password, confirmation });
    if (invalid) {
      setError(invalid);
      return;
    }
    await act(async () => {
      await api.request("/auth/reset-password", {
        method: "POST",
        body: { email: email.trim(), otp: code, new_password: password },
      });
      api.clearTokens();
      setPassword("");
      setConfirmation("");
      setCode("");
      setStage("done");
    }, resetFailureMessage);
  }
  return (
    <AuthShell
      eyebrow="Khôi phục tài khoản"
      title="Quên mật khẩu?"
      description="Xác nhận email và đặt mật khẩu mới để đăng nhập lại."
      footer={
        <p>
          <a href="/dang-nhap">Quay lại đăng nhập</a>
        </p>
      }
    >
      {stage === "done" ? (
        <div className="auth-success" role="status">
          <h2>Đã đặt lại mật khẩu</h2>
          <p>Các phiên đăng nhập cũ đã được thu hồi. Hãy đăng nhập bằng mật khẩu mới.</p>
          <a className="site-button site-button-primary" href="/dang-nhap">
            Đăng nhập với mật khẩu mới
          </a>
        </div>
      ) : (
        <form className="auth-form" onSubmit={submit} noValidate>
          <label className="auth-field" htmlFor="forgot-email">
            <span>Email tài khoản</span>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              value={email}
              readOnly={stage === "reset"}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          {stage === "reset" && (
            <>
              <label className="auth-field" htmlFor="reset-code">
                <span>Mã xác nhận</span>
                <input
                  id="reset-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                />
              </label>
              <PasswordField
                id="reset-password"
                label="Mật khẩu mới"
                value={password}
                onChange={setPassword}
                autoComplete="new-password"
              />
              <PasswordField
                id="reset-confirmation"
                label="Xác nhận mật khẩu mới"
                value={confirmation}
                onChange={setConfirmation}
                autoComplete="new-password"
              />
            </>
          )}
          {message && <p role="status">{message}</p>}
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="site-button site-button-primary auth-submit"
            disabled={busy}
            type="submit"
          >
            {busy ? "Đang xử lý…" : stage === "request" ? "Gửi hướng dẫn" : "Đặt lại mật khẩu"}
          </button>
          {stage === "reset" && (
            <>
              <button
                className="site-button site-button-outline"
                type="button"
                disabled={busy}
                onClick={() => void send()}
              >
                Gửi lại mã
              </button>
              <button
                className="site-button site-button-outline"
                type="button"
                disabled={busy}
                onClick={() => {
                  setStage("request");
                  setCode("");
                  setPassword("");
                  setConfirmation("");
                  setError("");
                  setMessage("");
                }}
              >
                Dùng email khác
              </button>
            </>
          )}
        </form>
      )}
    </AuthShell>
  );
}
