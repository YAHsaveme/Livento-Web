import { ArrowRight, CheckCircle2, LoaderCircle, LogIn, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { api, ApiError } from "../../api";
import type { TikTokExchangeCodeResponse } from "../../types";
import { AuthShell } from "../auth/AuthShell";
import { useDocumentTitle } from "../useDocumentTitle";
import {
  captureOAuthCallback,
  createOAuthExchangeOnce,
  oauthRestartMessage,
} from "../oauthCallback";
import { clearTikTokOAuthTenant, readTikTokOAuthRequest } from "./oauthStorage";

type CallbackState = "checking" | "guest" | "exchanging" | "success" | "error" | "idle";

const exchangeOnce = createOAuthExchangeOnce<TikTokExchangeCodeResponse>();

export function TikTokOAuthCallbackPage() {
  useDocumentTitle("Kết nối TikTok - LIVENTO");
  const [status, setStatus] = useState<CallbackState>("checking");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<TikTokExchangeCodeResponse | null>(null);

  const [callback] = useState(() => ({
    ...captureOAuthCallback(window.location.search),
    request: readTikTokOAuthRequest(),
    returnPath: `${window.location.pathname}${window.location.search}`,
  }));
  const { code, oauthState, oauthError, errorDescription, request, returnPath } = callback;

  useEffect(() => {
    let active = true;
    function finishError(message: string) {
      if (!active) return;
      window.history.replaceState({}, "", window.location.pathname);
      clearTikTokOAuthTenant();
      setMessage(message);
      setStatus("error");
    }
    async function complete() {
      if (oauthError) {
        finishError(errorDescription || "Nền tảng không cấp quyền cho yêu cầu kết nối.");
        return;
      }
      if (!code && !oauthState) {
        setStatus("idle");
        return;
      }
      if (!request || !code || !oauthState || request.state !== oauthState) {
        finishError(
          "Không tìm thấy yêu cầu kết nối hợp lệ trong tab này. Hãy bắt đầu lại từ Studio.",
        );
        return;
      }
      try {
        if (!api.token && !(await api.refreshSession())) {
          if (active) setStatus("guest");
          return;
        }
        if (!active) return;
        setStatus("exchanging");
        const result = await exchangeOnce([request.tenantID, "tiktok", oauthState, code], () =>
          api.exchangeTikTokAuthorizationCode(request.tenantID, code, oauthState),
        );
        if (!active) return;
        window.history.replaceState({}, "", window.location.pathname);
        clearTikTokOAuthTenant();
        setResult(result);
        setStatus("success");
      } catch (error) {
        finishError(
          error instanceof ApiError && error.code === "OAUTH_STATE_UNAVAILABLE"
            ? oauthRestartMessage
            : "Chưa thể hoàn tất kết nối. Hãy bắt đầu lại từ Studio để nhận yêu cầu mới.",
        );
      }
    }
    void complete();
    return () => {
      active = false;
    };
  }, [code, oauthState, oauthError, errorDescription, request]);

  return (
    <AuthShell
      eyebrow="Kết nối TikTok"
      title="Kết nối tài khoản TikTok"
      description="LIVENTO sẽ xác minh tài khoản trước khi hoàn tất kết nối."
      footer={
        <p>
          <a href="/studio">Quay lại Studio</a>
        </p>
      }
    >
      {status === "checking" && (
        <div className="auth-success" role="status">
          <LoaderCircle className="spin" size={28} />
          <h2>Đang kiểm tra kết nối</h2>
          <p>Vui lòng giữ nguyên trang này.</p>
        </div>
      )}
      {status === "exchanging" && (
        <div className="auth-success" role="status">
          <LoaderCircle className="spin" size={28} />
          <h2>Đang xác minh với TikTok</h2>
          <p>LIVENTO đang hoàn tất kết nối an toàn với TikTok.</p>
        </div>
      )}
      {status === "guest" && (
        <div className="auth-success">
          <LogIn size={28} />
          <h2>Đăng nhập để hoàn tất</h2>
          <p>Vui lòng đăng nhập trước khi gắn tài khoản TikTok vào không gian làm việc của bạn.</p>
          <a
            className="site-button site-button-primary"
            href={`/dang-nhap?returnTo=${encodeURIComponent(returnPath)}`}
          >
            Đăng nhập <ArrowRight size={17} />
          </a>
        </div>
      )}
      {status === "success" && result && (
        <div className="auth-success" role="status">
          {result.profile.avatar_url ? (
            <img className="tiktok-profile-avatar" src={result.profile.avatar_url} alt="" />
          ) : (
            <CheckCircle2 size={28} />
          )}
          <h2>Đã kết nối TikTok</h2>
          <p>
            Tài khoản{" "}
            <strong>{result.profile.display_name || result.connection.account_name}</strong> đã được
            gắn vào LIVENTO. Thông tin đăng nhập luôn được bảo vệ.
          </p>
          <a className="site-button site-button-primary" href="/studio">
            Mở Studio <ArrowRight size={17} />
          </a>
        </div>
      )}
      {status === "idle" && (
        <div className="auth-success">
          <CheckCircle2 size={28} />
          <h2>Kết nối TikTok từ Studio</h2>
          <p>Hãy bắt đầu từ Studio để kết nối tài khoản TikTok của bạn.</p>
          <a className="site-button site-button-primary" href="/studio">
            Kết nối từ Studio <ArrowRight size={17} />
          </a>
        </div>
      )}
      {status === "error" && (
        <div className="auth-success" role="alert">
          <ShieldAlert size={28} />
          <h2>Không thể kết nối TikTok</h2>
          <p>{message}</p>
          <a className="site-button site-button-outline" href="/studio">
            Thử lại từ Studio
          </a>
        </div>
      )}
    </AuthShell>
  );
}
