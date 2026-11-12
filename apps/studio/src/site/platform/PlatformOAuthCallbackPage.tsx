import { ArrowRight, CheckCircle2, LoaderCircle, LogIn, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { api, ApiError } from "../../api";
import { platformLabel } from "../../labels";
import { facebookConnectionError } from "../../features/facebook/connectionErrors";
import type { PlatformOAuthExchangeResponse } from "../../types";
import { AuthShell } from "../auth/AuthShell";
import { useDocumentTitle } from "../useDocumentTitle";
import {
  captureOAuthCallback,
  createOAuthExchangeOnce,
  oauthRestartMessage,
} from "../oauthCallback";
import { clearPlatformOAuthRequest, readPlatformOAuthRequest } from "./oauthStorage";

type CallbackState = "checking" | "guest" | "exchanging" | "success" | "error" | "idle";

const exchangeOnce = createOAuthExchangeOnce<PlatformOAuthExchangeResponse>();

export function PlatformOAuthCallbackPage() {
  useDocumentTitle("Kết nối kênh bán hàng - LIVENTO");
  const [status, setStatus] = useState<CallbackState>("checking");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<PlatformOAuthExchangeResponse | null>(null);
  const [callback] = useState(() => ({
    ...captureOAuthCallback(window.location.search),
    request: readPlatformOAuthRequest(),
    returnPath: `${window.location.pathname}${window.location.search}`,
  }));
  const { code, oauthState, oauthError, errorDescription, request, returnPath } = callback;

  useEffect(() => {
    let active = true;
    function finishError(message: string) {
      if (!active) return;
      window.history.replaceState({}, "", window.location.pathname);
      clearPlatformOAuthRequest();
      setMessage(message);
      setStatus("error");
    }
    async function complete() {
      if (oauthError) {
        finishError(
          request?.platform === "facebook" || !request
            ? facebookConnectionError({ code: oauthError, message: errorDescription })
            : "Nền tảng chưa cấp quyền kết nối. Hãy thử lại từ Studio.",
        );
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
        const result = await exchangeOnce(
          [request.tenantID, request.platform, oauthState, code],
          () =>
            api.exchangePlatformAuthorizationCode(
              request.tenantID,
              request.platform,
              code,
              oauthState,
            ),
        );
        if (!active) return;
        if (request.platform === "facebook" && result.connections.length === 0) {
          finishError(facebookConnectionError("no pages found"));
          return;
        }
        window.history.replaceState({}, "", window.location.pathname);
        clearPlatformOAuthRequest();
        setResult(result);
        setStatus("success");
      } catch (error) {
        finishError(
          error instanceof ApiError && error.code === "OAUTH_STATE_UNAVAILABLE"
            ? oauthRestartMessage
            : error instanceof ApiError &&
                error.code === "PLATFORM_AUTHORIZATION_REQUIRED" &&
                request.platform === "tiktok_shop"
              ? "TikTok Shop chưa xác nhận quyền của tài khoản người bán. Hãy quay lại Studio và kết nối bằng tài khoản TikTok Shop của cửa hàng."
              : request.platform === "facebook"
                ? facebookConnectionError(error)
                : "Chưa thể hoàn tất kết nối. Hãy bắt đầu lại từ Studio để nhận yêu cầu mới.",
        );
      }
    }
    void complete();
    return () => {
      active = false;
    };
  }, [code, oauthState, oauthError, errorDescription, request]);

  const name = result
    ? platformLabel(result.platform)
    : request
      ? platformLabel(request.platform)
      : "kênh bán hàng";
  return (
    <AuthShell
      eyebrow="Kết nối kênh bán hàng"
      title={`Kết nối ${name}`}
      description="LIVENTO xác minh và bảo vệ thông tin tài khoản trước khi đưa kênh vào Studio."
      footer={
        <p>
          <a href="/studio">Quay lại Studio</a>
        </p>
      }
    >
      {(status === "checking" || status === "exchanging") && (
        <div className="auth-success" role="status">
          <LoaderCircle className="spin" size={28} />
          <h2>Đang hoàn tất kết nối</h2>
          <p>Vui lòng giữ nguyên trang này.</p>
        </div>
      )}
      {status === "guest" && (
        <div className="auth-success">
          <LogIn size={28} />
          <h2>Đăng nhập để hoàn tất</h2>
          <p>Đăng nhập lại để gắn kênh vào đúng không gian làm việc của bạn.</p>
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
          <CheckCircle2 size={28} />
          <h2>Đã kết nối {name}</h2>
          <p>{result.connections.length} tài khoản đủ điều kiện đã được đưa vào LIVENTO.</p>
          <a className="site-button site-button-primary" href="/studio">
            Mở Studio <ArrowRight size={17} />
          </a>
        </div>
      )}
      {status === "idle" && (
        <div className="auth-success">
          <CheckCircle2 size={28} />
          <h2>Kết nối kênh từ Studio</h2>
          <p>Hãy bắt đầu từ Studio để chọn kênh bạn muốn kết nối.</p>
          <a className="site-button site-button-primary" href="/studio">
            Mở Studio <ArrowRight size={17} />
          </a>
        </div>
      )}
      {status === "error" && (
        <div className="auth-success" role="alert">
          <ShieldAlert size={28} />
          <h2>Không thể hoàn tất kết nối</h2>
          <p>{message}</p>
          <a className="site-button site-button-outline" href="/studio">
            Thử lại
          </a>
        </div>
      )}
    </AuthShell>
  );
}
