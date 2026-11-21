import { ArrowRight, CheckCircle2, LoaderCircle, LogIn, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../api";
import { useDocumentTitle } from "../useDocumentTitle";
import { AuthShell } from "./AuthShell";
import { readableAuthError } from "./authValidation";

type InvitationState = "checking" | "guest" | "ready" | "accepting" | "success" | "error";

export function InvitationPage() {
  useDocumentTitle("Lời mời tham gia LIVENTO");
  const [state, setState] = useState<InvitationState>("checking");
  const [error, setError] = useState("");
  const [acceptedTenant, setAcceptedTenant] = useState("");
  const token = new URLSearchParams(window.location.search).get("token")?.trim() || "";
  const returnPath = window.location.pathname + window.location.search;
  const authQuery = `?returnTo=${encodeURIComponent(returnPath)}`;

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setState("checking");
    setError("");
    let active = true;
    async function checkSession() {
      if (!token) {
        setError("Liên kết lời mời không hợp lệ.");
        setState("error");
        return;
      }
      if (api.token || (await api.refreshSession())) {
        if (active) setState("ready");
      } else if (active) {
        setState("guest");
      }
    }
    void checkSession().catch((e) => {
      if (active) {
        setError(readableAuthError(e));
        setState("error");
      }
    });
    return () => {
      active = false;
    };
  }, [token, attempt]);

  async function accept() {
    setState("accepting");
    setError("");
    try {
      const member = await api.acceptWorkspaceInvitation(token);
      if (!member.tenant_id?.trim())
        throw Error(
          "Chưa xác định được không gian làm việc vừa tham gia. Vui lòng thử lại lời mời.",
        );
      setAcceptedTenant(member.tenant_id);
      setState("success");
    } catch (acceptError) {
      setError(readableAuthError(acceptError));
      setState("error");
    }
  }

  return (
    <AuthShell
      eyebrow="Lời mời tham gia"
      title="Tham gia LIVENTO"
      description="Xác nhận tài khoản trước khi tham gia không gian làm việc."
      footer={
        <p>
          <a href="/">Về trang chủ LIVENTO</a>
        </p>
      }
    >
      {state === "checking" && (
        <div className="auth-success" role="status">
          <LoaderCircle className="spin" size={28} />
          <h2>Đang kiểm tra phiên</h2>
          <p>LIVENTO đang xác thực liên kết và tài khoản của bạn.</p>
        </div>
      )}
      {state === "guest" && (
        <div className="auth-success">
          <LogIn size={28} />
          <h2>Đăng nhập để tiếp tục</h2>
          <p>Lời mời chỉ được chấp nhận bởi đúng địa chỉ email đã nhận thư.</p>
          <a className="site-button site-button-primary" href={`/dang-nhap${authQuery}`}>
            Đăng nhập <ArrowRight size={17} />
          </a>
          <a className="site-button site-button-outline" href={`/dang-ky${authQuery}`}>
            Tạo tài khoản
          </a>
        </div>
      )}
      {state === "ready" && (
        <div className="auth-success">
          <ShieldCheck size={28} />
          <h2>Xác nhận tham gia</h2>
          <p>Vai trò và quyền sử dụng sẽ được xác nhận theo email tài khoản của bạn.</p>
          <button
            className="site-button site-button-primary"
            type="button"
            onClick={() => void accept()}
          >
            Chấp nhận lời mời <ArrowRight size={17} />
          </button>
        </div>
      )}
      {state === "accepting" && (
        <div className="auth-success" role="status">
          <LoaderCircle className="spin" size={28} />
          <h2>Đang xác nhận lời mời</h2>
          <p>Vui lòng giữ nguyên trang này.</p>
        </div>
      )}
      {state === "success" && (
        <div className="auth-success" role="status">
          <CheckCircle2 size={28} />
          <h2>Đã tham gia thành công</h2>
          <p>Tài khoản của bạn đã có quyền truy cập mới.</p>
          <a
            className="site-button site-button-primary"
            href={`/studio?workspace=${encodeURIComponent(acceptedTenant)}`}
          >
            Mở Studio <ArrowRight size={17} />
          </a>
        </div>
      )}
      {state === "error" && (
        <div className="auth-success" role="alert">
          <ShieldCheck size={28} />
          <h2>Chưa thể tiếp tục lời mời</h2>
          {token && (
            <button
              type="button"
              className="site-button site-button-primary"
              onClick={() => setAttempt((value) => value + 1)}
            >
              Thử lại lời mời
            </button>
          )}
          <p>{error}</p>
          <a className="site-button site-button-outline" href={`/dang-nhap${authQuery}`}>
            Đăng nhập bằng email được mời
          </a>
        </div>
      )}
    </AuthShell>
  );
}
