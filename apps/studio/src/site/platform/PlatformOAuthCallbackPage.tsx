import { ArrowRight, CheckCircle2, LoaderCircle, LogIn, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../api";
import { platformLabel } from "../../labels";
import type { PlatformOAuthExchangeResponse } from "../../types";
import { AuthShell } from "../auth/AuthShell";
import { useDocumentTitle } from "../useDocumentTitle";
import { clearPlatformOAuthRequest, readPlatformOAuthRequest } from "./oauthStorage";

type CallbackState = "checking" | "guest" | "exchanging" | "success" | "error" | "idle";

const exchanges = new Map<string, Promise<PlatformOAuthExchangeResponse>>();

function exchangeOnce(
  tenantID: string,
  platform: PlatformOAuthExchangeResponse["platform"],
  code: string,
  state: string,
) {
  const key = `${tenantID}:${platform}:${code}`;
  const existing = exchanges.get(key);
  if (existing) return existing;
  const request = api
    .exchangePlatformAuthorizationCode(tenantID, platform, code, state)
    .catch((error) => {
      exchanges.delete(key);
      throw error;
    });
  exchanges.set(key, request);
  return request;
}

export function PlatformOAuthCallbackPage() {
  useDocumentTitle("Kết nối kênh bán hàng - LIVENTO");
  const [status, setStatus] = useState<CallbackState>("checking");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<PlatformOAuthExchangeResponse | null>(null);
  const request = readPlatformOAuthRequest();
  const params = new URLSearchParams(window.location.search);
  const code = (params.get("code") || params.get("auth_code") || "").trim();
  const oauthState = params.get("state")?.trim() || "";
  const oauthError = params.get("error")?.trim() || "";
  const errorDescription = params.get("error_description")?.trim() || "";
  const returnPath = `${window.location.pathname}${window.location.search}`;

  useEffect(() => {
    let active = true;
    async function complete() {
      if (oauthError) {
        setMessage(errorDescription || "Nền tảng không cấp quyền cho yêu cầu kết nối.");
        setStatus("error");
        return;
      }
      if (!code && !oauthState) {
        setStatus("idle");
        return;
      }
      if (!request || !code || !oauthState) {
        setMessage("Không tìm thấy yêu cầu kết nối hợp lệ. Hãy quay lại Studio và thực hiện lại.");
        setStatus("error");
        return;
      }
      if (!api.token && !(await api.refreshSession())) {
        if (active) setStatus("guest");
        return;
      }
      if (active) setStatus("exchanging");
      try {
        const exchange = await exchangeOnce(request.tenantID, request.platform, code, oauthState);
        if (!active) return;
        clearPlatformOAuthRequest();
        window.history.replaceState({}, "", window.location.pathname);
        setResult(exchange);
        setStatus("success");
      } catch (error) {
        if (!active) return;
        setMessage(error instanceof Error ? error.message : "Không thể hoàn tất kết nối nền tảng.");
        setStatus("error");
      }
    }
    void complete();
    return () => {
      active = false;
    };
  }, [code, errorDescription, oauthError, oauthState, request?.platform, request?.tenantID]);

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
          <p>Đăng nhập lại để gắn kênh vào đúng doanh nghiệp của bạn.</p>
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
          <h2>Kết nối đã sẵn sàng</h2>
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
            Thử lại từ Studio
          </a>
        </div>
      )}
    </AuthShell>
  );
}
