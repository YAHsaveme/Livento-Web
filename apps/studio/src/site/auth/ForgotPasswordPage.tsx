import { ArrowLeft, ArrowRight, CheckCircle2, LoaderCircle } from "lucide-react";
import { FormEvent, useState } from "react";
import { api } from "../../api";
import { useDocumentTitle } from "../useDocumentTitle";
import { AuthShell } from "./AuthShell";
import { readableAuthError, validateEmail } from "./authValidation";

export function ForgotPasswordPage() {
  useDocumentTitle("Khôi phục mật khẩu LIVENTO");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!validateEmail(email)) return setError("Vui lòng nhập địa chỉ email hợp lệ.");
    setLoading(true);
    setError("");
    try {
      await api.requestPasswordReset(email.trim());
      setSent(true);
    } catch (submitError) {
      setError(readableAuthError(submitError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Khôi phục tài khoản"
      title="Quên mật khẩu?"
      description="Nhập email đã đăng ký. LIVENTO sẽ gửi hướng dẫn xác minh an toàn."
      footer={
        <p>
          <a href="/dang-nhap">
            <ArrowLeft size={15} /> Quay lại đăng nhập
          </a>
        </p>
      }
    >
      {sent ? (
        <div className="auth-success" role="status">
          <CheckCircle2 size={28} />
          <h2>Kiểm tra hộp thư của bạn</h2>
          <p>
            Nếu email <strong>{email}</strong> tồn tại trong hệ thống, hướng dẫn khôi phục sẽ được
            gửi trong ít phút.
          </p>
          <a className="site-button site-button-outline" href="/dang-nhap">
            Về trang đăng nhập
          </a>
        </div>
      ) : (
        <form className="auth-form" onSubmit={submit} noValidate>
          <label className="auth-field" htmlFor="forgot-email">
            <span>Email tài khoản</span>
            <input
              id="forgot-email"
              type="email"
              value={email}
              autoComplete="email"
              placeholder="ban@doanhnghiep.vn"
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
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
                <LoaderCircle className="spin" size={18} /> Đang gửi
              </>
            ) : (
              <>
                Gửi hướng dẫn <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
