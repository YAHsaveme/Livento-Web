import { needsAccountVerification, verificationReturnPath } from "../../auth/accountVerification";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { api } from "../../api";
import { useDocumentTitle } from "../useDocumentTitle";
import { AuthShell } from "./AuthShell";
import { GoogleButton } from "./GoogleButton";
import { PasswordField } from "./PasswordField";
import { readableAuthError, validateEmail } from "./authValidation";
import { safeReturnPath } from "../../customer/format";

export function LoginPage() {
  useDocumentTitle("Đăng nhập LIVENTO");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const returnTo = safeReturnPath(new URLSearchParams(window.location.search).get("returnTo"));
  const registerURL = `/dang-ky?returnTo=${encodeURIComponent(returnTo)}`;

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("oauth") !== "complete") return;
    let active = true;
    setLoading(true);
    void api
      .refreshSession()
      .then((ok) => {
        if (!active) return;
        if (!ok) throw new Error("Phiên Google đã hết hạn. Vui lòng đăng nhập lại.");
        window.location.replace(
          needsAccountVerification(api.token) ? verificationReturnPath(returnTo) : returnTo,
        );
      })
      .catch((e) => {
        if (active) setError(readableAuthError(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [returnTo]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!validateEmail(email)) {
      setError("Vui lòng nhập địa chỉ email hợp lệ.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await api.login(email.trim(), password, remember);
      window.location.assign(
        needsAccountVerification(api.token) ? verificationReturnPath(returnTo) : returnTo,
      );
    } catch (submitError) {
      setError(readableAuthError(submitError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Chào mừng trở lại"
      title="Đăng nhập LIVENTO"
      description="Tiếp tục vào không gian quản lý và phiên livestream của bạn."
      footer={
        <p>
          Chưa có tài khoản? <a href={registerURL}>Tạo tài khoản</a>
        </p>
      }
    >
      <GoogleButton />
      <div className="auth-separator">
        <span>hoặc dùng email</span>
      </div>
      <form className="auth-form" onSubmit={submit} noValidate>
        <label className="auth-field" htmlFor="login-email">
          <span>Email công việc</span>
          <input
            id="login-email"
            type="email"
            value={email}
            autoComplete="email"
            placeholder="ban@doanhnghiep.vn"
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <PasswordField
          id="login-password"
          label="Mật khẩu"
          value={password}
          autoComplete="current-password"
          placeholder="Nhập mật khẩu"
          onChange={setPassword}
        />
        <div className="auth-form-options">
          <label className="auth-check">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
            />
            <span>Duy trì đăng nhập</span>
          </label>
          <a href="/quen-mat-khau">Quên mật khẩu?</a>
        </div>
        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}
        <button
          className="site-button site-button-primary auth-submit"
          type="submit"
          disabled={loading}
        >
          {loading ? (
            <>
              <LoaderCircle className="spin" size={18} /> Đang xác thực
            </>
          ) : (
            <>
              Đăng nhập <ArrowRight size={18} />
            </>
          )}
        </button>
      </form>
    </AuthShell>
  );
}
