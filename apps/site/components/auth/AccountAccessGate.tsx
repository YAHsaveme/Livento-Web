"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { safeReturnPath } from "@livento/web-contract";
import {
  getAccountState,
  requestEmailVerification,
  finishEmailVerification,
  acceptCurrentLegal,
  type AccountState,
} from "@/lib/api";

export function AccountAccessGate({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountState | null>(null);
  const [code, setCode] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    void getAccountState()
      .then((a) => {
        if (active) setAccount(a);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Không thể kiểm tra tài khoản.");
      });
    return () => {
      active = false;
    };
  }, []);
  if (account?.email_verified && account.legal_version === account.required_legal_version)
    return children;
  return (
    <section className="auth-form" aria-labelledby="account-gate-heading">
      <h1 id="account-gate-heading">Xác minh trước khi bắt đầu</h1>
      {!account && !error && <p role="status">Đang kiểm tra tài khoản…</p>}
      {account && (
        <>
          <p>Email: {account.email}</p>
          {!account.email_verified ? (
            <>
              <button
                className="button button-outline"
                type="button"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await requestEmailVerification();
                    setNotice("Đã yêu cầu gửi mã. Kiểm tra hộp thư và thư rác.");
                  })
                }
              >
                Nhận mã / Gửi lại mã
              </button>
              <label className="field">
                <span>Mã 6 chữ số</span>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              </label>
              <button
                className="button button-primary"
                type="button"
                disabled={busy || code.length !== 6}
                onClick={() =>
                  void act(async () => {
                    setAccount(await finishEmailVerification(code));
                  })
                }
              >
                Xác minh email
              </button>
            </>
          ) : (
            <>
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                />
                <span>
                  Tôi đồng ý <Link href="/dieu-khoan">Điều khoản</Link> và{" "}
                  <Link href="/bao-mat">Chính sách bảo mật</Link>, phiên bản{" "}
                  {account.required_legal_version}.
                </span>
              </label>
              <button
                className="button button-primary"
                type="button"
                disabled={busy || !accepted}
                onClick={() =>
                  void act(async () => {
                    setAccount(await acceptCurrentLegal(account.required_legal_version));
                    const returnTo = safeReturnPath(
                      new URLSearchParams(window.location.search).get("returnTo"),
                    );
                    if (returnTo !== "/studio" && !returnTo.includes("verify=1"))
                      window.location.assign(returnTo);
                  })
                }
              >
                Đồng ý và tiếp tục
              </button>
            </>
          )}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {!account && error && (
        <>
          <button
            type="button"
            onClick={() => void act(async () => setAccount(await getAccountState()))}
          >
            Thử lại
          </button>
          <Link href="/dang-nhap">Đăng nhập</Link>
        </>
      )}
    </section>
  );
}
