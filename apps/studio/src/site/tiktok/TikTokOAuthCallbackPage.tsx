import { ArrowRight, CheckCircle2, LoaderCircle, LogIn, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../api";
import type { TikTokExchangeCodeResponse } from "../../types";
import { AuthShell } from "../auth/AuthShell";
import { useDocumentTitle } from "../useDocumentTitle";
import { clearTikTokOAuthTenant, readTikTokOAuthTenant } from "./oauthStorage";

type CallbackState = "checking" | "guest" | "exchanging" | "success" | "error" | "idle";

const exchanges = new Map<string, Promise<TikTokExchangeCodeResponse>>();

function exchangeOnce(tenantID: string, code: string, state: string) {
  const key = `${tenantID}:${code}`;
  const existing = exchanges.get(key);
  if (existing) return existing;

  const request = api.exchangeTikTokAuthorizationCode(tenantID, code, state).catch((error) => {
    exchanges.delete(key);
    throw error;
  });
  exchanges.set(key, request);
  return request;
}

export function TikTokOAuthCallbackPage() {
  useDocumentTitle("Kết nối TikTok - LIVENTO");
  const [status, setStatus] = useState<CallbackState>("checking");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<TikTokExchangeCodeResponse | null>(null);

  const params = new URLSearchParams(window.location.search);
  const code = params.get("code")?.trim() || "";
  const oauthState = params.get("state")?.trim() || "";
  const oauthError = params.get("error")?.trim() || "";
  const oauthErrorDescription = params.get("error_description")?.trim() || "";
  const tenantID = readTikTokOAuthTenant();
  const returnPath = `${window.location.pathname}${window.location.search}`;

  useEffect(() => {
    let active = true;

    async function completeOAuth() {
      if (oauthError) {
        setMessage(oauthErrorDescription || "TikTok không cấp quyền cho yêu cầu kết nối.");
        setStatus("error");
        return;
      }
      if (!code && !oauthState) {
        setStatus("idle");
        return;
      }
      if (!code || !oauthState) {
        setMessage("TikTok chưa trả về đủ thông tin để hoàn tất kết nối.");
        setStatus("error");
        return;
      }
      if (!tenantID) {
        setMessage(
          "Không tìm thấy doanh nghiệp đã khởi tạo yêu cầu. Hãy quay lại Studio và kết nối lại.",
        );
        setStatus("error");
        return;
      }

      if (!api.token && !(await api.refreshSession())) {
        if (active) setStatus("guest");
        return;
      }

      if (active) setStatus("exchanging");
      try {
        const exchangeResult = await exchangeOnce(tenantID, code, oauthState);
        if (!active) return;
        clearTikTokOAuthTenant();
        window.history.replaceState({}, "", window.location.pathname);
        setResult(exchangeResult);
        setStatus("success");
      } catch (error) {
        if (!active) return;
        setMessage(error instanceof Error ? error.message : "Không thể hoàn tất kết nối TikTok.");
        setStatus("error");
      }
    }

    void completeOAuth();
    return () => {
      active = false;
    };
  }, [code, oauthError, oauthErrorDescription, oauthState, tenantID]);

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
          <p>Vui lòng đăng nhập trước khi gắn tài khoản TikTok vào doanh nghiệp của bạn.</p>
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
          <h2>Kết nối TikTok đã sẵn sàng</h2>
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
