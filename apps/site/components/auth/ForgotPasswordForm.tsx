"use client";
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  readableAuthError,
  resetFailureMessage,
  routePaths,
  validateEmail,
  validateResetForm,
} from "@livento/web-contract";
import { requestPasswordReset, resetPassword } from "@/lib/api";
import { PasswordField } from "./PasswordField";

function isRateLimited(e: unknown) {
  return e instanceof Error && "status" in e && Number(e.status) === 429;
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [stage, setStage] = useState<"request" | "reset" | "done">("request");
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
        await requestPasswordReset(email.trim());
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
      await resetPassword({ email: email.trim(), otp: code, new_password: password });
      setPassword("");
      setConfirmation("");
      setCode("");
      setStage("done");
    }, resetFailureMessage);
  }
  if (stage === "done")
    return (
      <div className="auth-success" role="status">
        <strong>Đã đặt lại mật khẩu</strong>
        <p>Các phiên đăng nhập cũ đã được thu hồi. Hãy đăng nhập bằng mật khẩu mới.</p>
        <Link className="button button-primary button-large" href={routePaths.login}>
          Đăng nhập với mật khẩu mới
        </Link>
      </div>
    );
  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <label className="field">
        <span>Email tài khoản</span>
        <input
          type="email"
          value={email}
          required
          autoComplete="email"
          inputMode="email"
          placeholder="ten@doanhnghiep.vn"
          readOnly={stage === "reset"}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      {stage === "reset" && (
        <>
          <label className="field">
            <span>Mã xác nhận</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
            />
          </label>
          <PasswordField
            name="reset-password"
            label="Mật khẩu mới"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
          />
          <PasswordField
            name="reset-confirmation"
            label="Xác nhận mật khẩu mới"
            value={confirmation}
            onChange={setConfirmation}
            autoComplete="new-password"
          />
        </>
      )}
      {message && (
        <p className="form-message" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="form-message form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="button button-primary button-large auth-submit"
        type="submit"
        disabled={busy}
      >
        {busy ? "Đang xử lý…" : stage === "request" ? "Gửi hướng dẫn" : "Đặt lại mật khẩu"}
      </button>
      {stage === "reset" && (
        <>
          <button
            className="button button-secondary button-large"
            type="button"
            disabled={busy}
            onClick={() => void send()}
          >
            Gửi lại mã
          </button>
          <button
            className="button button-secondary button-large"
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
  );
}
