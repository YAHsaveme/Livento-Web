import { verificationReturnPath } from "../../auth/accountVerification";
import { ArrowRight, Check, LoaderCircle } from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { api } from "../../api";
import { useDocumentTitle } from "../useDocumentTitle";
import { AuthShell } from "./AuthShell";
import { GoogleButton } from "./GoogleButton";
import { PasswordField } from "./PasswordField";
import { passwordStrength, readableAuthError, validateEmail } from "./authValidation";
import { safeReturnPath } from "../../customer/format";
import { meetsServerPasswordRule, passwordRuleMessage } from "@livento/web-contract";

export function RegisterPage() {
  useDocumentTitle("Đăng ký LIVENTO");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const strength = useMemo(() => passwordStrength(password), [password]);
  const returnTo = safeReturnPath(new URLSearchParams(window.location.search).get("returnTo"));
  const joiningWorkspace = returnTo.startsWith("/tham-gia?");
  const loginURL = `/dang-nhap?returnTo=${encodeURIComponent(returnTo)}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (fullName.trim().length < 2) return setError("Vui lòng nhập họ và tên.");
    if (!validateEmail(email)) return setError("Vui lòng nhập địa chỉ email hợp lệ.");
    if (!joiningWorkspace && workspaceName.trim().length < 2)
      return setError("Vui lòng nhập tên không gian làm việc.");
    if (!meetsServerPasswordRule(password)) return setError(passwordRuleMessage);
    if (password !== confirmation) return setError("Mật khẩu xác nhận chưa khớp.");
    if (!accepted) return setError("Bạn cần đồng ý với Điều khoản và Chính sách bảo mật.");
    setLoading(true);
    setError("");
    try {
      await api.register(
        email.trim(),
        password,
        fullName.trim(),
        joiningWorkspace ? "" : workspaceName.trim(),
      );
      await api.login(email.trim(), password, true);
      if (!joiningWorkspace)
        sessionStorage.setItem("livento.pending_workspace_name", workspaceName.trim());
      window.location.assign(verificationReturnPath(returnTo));
    } catch (submitError) {
      setError(readableAuthError(submitError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Bắt đầu với Livento"
      title="Tạo tài khoản LIVENTO"
      description={
        joiningWorkspace
          ? "Tạo tài khoản bằng đúng email đã nhận lời mời."
          : "Đăng ký tài khoản và thiết lập không gian làm việc đầu tiên."
      }
      footer={
        <p>
          Đã có tài khoản? <a href={loginURL}>Đăng nhập</a>
        </p>
      }
    >
      <GoogleButton />
      <div className="auth-separator">
        <span>Hoặc đăng ký bằng email</span>
      </div>
      <form className="auth-form" onSubmit={submit} noValidate>
        <label className="auth-field" htmlFor="register-name">
          <span>Họ và tên</span>
          <input
            id="register-name"
            value={fullName}
            autoComplete="name"
            placeholder="Nguyễn Minh Anh"
            onChange={(event) => setFullName(event.target.value)}
            required
          />
        </label>
        <label className="auth-field" htmlFor="register-email">
          <span>Email công việc</span>
          <input
            id="register-email"
            type="email"
            value={email}
            autoComplete="email"
            placeholder="ban@doanhnghiep.vn"
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        {!joiningWorkspace && (
          <label className="auth-field" htmlFor="register-workspace">
            <span>Tên không gian làm việc</span>
            <input
              id="register-workspace"
              value={workspaceName}
              autoComplete="organization"
              placeholder="Không gian làm việc của bạn"
              maxLength={120}
              onChange={(event) => setWorkspaceName(event.target.value)}
              required
            />
          </label>
        )}
        <PasswordField
          id="register-password"
          label="Mật khẩu"
          value={password}
          autoComplete="new-password"
          placeholder="Tối thiểu 12 ký tự"
          onChange={setPassword}
        />
        <div className="password-strength" aria-label={`Độ mạnh mật khẩu ${strength} trên 4`}>
          <span className={strength >= 1 ? "active" : ""} />
          <span className={strength >= 2 ? "active" : ""} />
          <span className={strength >= 3 ? "active" : ""} />
          <span className={strength >= 4 ? "active" : ""} />
          <small>{strength < 2 ? "Yếu" : strength < 4 ? "Đạt yêu cầu" : "Mạnh"}</small>
        </div>
        <PasswordField
          id="register-confirmation"
          label="Xác nhận mật khẩu"
          value={confirmation}
          autoComplete="new-password"
          placeholder="Nhập lại mật khẩu"
          onChange={setConfirmation}
        />
        <label className="auth-check auth-terms">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
          />
          <span>
            Tôi đồng ý với <a href="/dieu-khoan">Điều khoản</a> và{" "}
            <a href="/bao-mat">Chính sách bảo mật</a>.
          </span>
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
              <LoaderCircle className="spin" size={18} /> Đang tạo tài khoản
            </>
          ) : (
            <>
              Tạo tài khoản <ArrowRight size={18} />
            </>
          )}
        </button>
        <p className="auth-benefit">
          <Check size={15} /> Không yêu cầu thông tin thanh toán khi tạo tài khoản
        </p>
      </form>
    </AuthShell>
  );
}
