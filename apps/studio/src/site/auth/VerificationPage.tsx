import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../api";
import type { TokenResponse } from "../../types";
import { safeReturnPath, workspaceSlug } from "../../customer/format";
import { AuthShell } from "./AuthShell";
import { readableAuthError } from "./authValidation";
import { useDocumentTitle } from "../useDocumentTitle";

type Account = {
  email: string;
  email_verified: boolean;
  legal_version: string;
  required_legal_version: string;
  // Name typed at sign-up, kept by the API so verification can finish in another browser (absent on old API).
  pending_workspace_name?: string;
};

// Same-document hand-off signal for SiteRouter/App (they read window.location on render only).
export const siteRouteEvent = "livento:site-route";

/** Studio destinations stay in this document: the App chunk and auth data are already loaded, so a
 * full reload would only replay the whole start-up chain behind two loading screens. pushState
 * keeps the history behaviour of the old navigation (Back still returns to the verification page);
 * every other destination keeps the document load the flows before it expect. */
function openDestination(destination: string) {
  if (destination === "/studio" || destination.startsWith("/studio?")) {
    window.history.pushState({}, "", destination);
    window.dispatchEvent(new Event(siteRouteEvent));
  } else {
    window.location.assign(destination);
  }
}
export function VerificationPage() {
  useDocumentTitle("Xác minh tài khoản LIVENTO");
  const [account, setAccount] = useState<Account | null>(null);
  const [code, setCode] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const returnTo = safeReturnPath(new URLSearchParams(window.location.search).get("returnTo"));
  async function loadAccount() {
    setAccount(await api.request<Account>("/auth/me", {}));
  }
  useEffect(() => {
    let active = true;
    // The next step is Studio: start pulling its lazy chunk while the person verifies, so the
    // hand-off below shows only the data gate instead of a second chunk loader.
    void import("../../components/studio/ProfessionalLiveStudio").catch(() => undefined);
    void (async () => {
      if (!api.token && !(await api.refreshSession())) {
        window.location.assign(
          `/dang-nhap?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`,
        );
        return;
      }
      const value = await api.request<Account>("/auth/me", {});
      if (active) setAccount(value);
    })().catch((e) => {
      if (active) setError(readableAuthError(e));
    });
    return () => {
      active = false;
    };
  }, []);
  async function act(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await task();
    } catch (e) {
      setError(readableAuthError(e));
    } finally {
      setBusy(false);
    }
  }
  async function verify(event: FormEvent) {
    event.preventDefault();
    await act(async () => {
      const tokens = await api.request<TokenResponse>("/auth/me/verify-email", {
        method: "POST",
        body: { code },
      });
      api.setTokens(tokens);
      await loadAccount();
      setMessage("Email đã được xác minh.");
    });
  }
  async function finish() {
    await act(async () => {
      if (!account?.email_verified) return;
      if (account.legal_version !== account.required_legal_version) {
        if (!accepted) throw new Error("Vui lòng đọc và đồng ý điều khoản.");
        const tokens = await api.request<TokenResponse>("/auth/me/legal-consent", {
          method: "POST",
          body: { version: account.required_legal_version },
        });
        api.setTokens(tokens);
      }
      const pending =
        account.pending_workspace_name?.trim() ||
        sessionStorage.getItem("livento.pending_workspace_name");
      if (pending) {
        if ((await api.listWorkspaces()).length === 0)
          await api.createWorkspace(pending, workspaceSlug(pending));
        sessionStorage.removeItem("livento.pending_workspace_name");
      }
      openDestination(returnTo.includes("verify=1") ? "/studio" : returnTo);
    });
  }
  return (
    <AuthShell
      eyebrow="Bảo vệ tài khoản"
      title="Xác minh trước khi bắt đầu"
      description="Xác nhận email của bạn để sử dụng Livento."
      footer={
        <p>
          Cần trợ giúp? <a href="/lien-he">Liên hệ hỗ trợ</a>.
        </p>
      }
    >
      <div className="auth-stack">
        {!account && !error && <p role="status">Đang kiểm tra tài khoản…</p>}
        {account && (
          <>
            <p>
              Email: <strong>{account.email}</strong>
            </p>
            {!account.email_verified ? (
              <form className="auth-form" onSubmit={(e) => void verify(e)}>
                <button
                  type="button"
                  className="site-button site-button-outline"
                  disabled={busy}
                  onClick={() =>
                    void act(async () => {
                      await api.request("/auth/me/verification", { method: "POST", body: {} });
                      setMessage(
                        "Đã yêu cầu gửi mã. Kiểm tra hộp thư và thư rác; chờ một phút trước khi gửi lại.",
                      );
                    })
                  }
                >
                  Nhận mã xác minh / Gửi lại mã
                </button>
                <label className="auth-field" htmlFor="verification-code">
                  <span>Mã 6 chữ số</span>
                  <input
                    id="verification-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    required
                  />
                </label>
                <button
                  className="site-button site-button-primary"
                  disabled={busy || code.length !== 6}
                >
                  Xác minh email
                </button>
              </form>
            ) : (
              <>
                <p>Email đã xác minh.</p>
                {account.legal_version !== account.required_legal_version && (
                  <label className="auth-check">
                    <input
                      type="checkbox"
                      checked={accepted}
                      onChange={(e) => setAccepted(e.target.checked)}
                    />
                    <span>
                      Tôi đồng ý{" "}
                      <a href="/dieu-khoan" target="_blank" rel="noreferrer">
                        Điều khoản
                      </a>{" "}
                      và{" "}
                      <a href="/bao-mat" target="_blank" rel="noreferrer">
                        Chính sách bảo mật
                      </a>
                      , phiên bản {account.required_legal_version}.
                    </span>
                  </label>
                )}
                <button
                  className="site-button site-button-primary"
                  disabled={
                    busy || (account.legal_version !== account.required_legal_version && !accepted)
                  }
                  onClick={() => void finish()}
                >
                  Tiếp tục
                </button>
              </>
            )}
          </>
        )}
        {message && <p role="status">{message}</p>}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        {error && !account && (
          <button type="button" onClick={() => void act(loadAccount)}>
            Thử lại
          </button>
        )}
        <p>
          <button
            type="button"
            className="site-button site-button-outline"
            disabled={busy}
            onClick={() => {
              void api.request("/auth/logout", { method: "POST", body: {} }).finally(() => {
                api.clearTokens();
                window.location.assign("/dang-nhap");
              });
            }}
          >
            Đăng xuất
          </button>
        </p>
      </div>
    </AuthShell>
  );
}
