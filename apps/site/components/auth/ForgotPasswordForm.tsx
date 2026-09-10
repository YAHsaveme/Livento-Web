"use client";

import { readableAuthError, routePaths, validateEmail } from "@livento/web-contract";
import { ArrowRight, CheckCircle2, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { requestPasswordReset } from "@/lib/api";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validateEmail(email)) return setError("Hãy nhập một địa chỉ email hợp lệ.");
    setBusy(true);
    setError("");
    try {
      await requestPasswordReset(email);
      setComplete(true);
    } catch (caught) {
      setError(readableAuthError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (complete) {
    return (
      <div className="auth-success" role="status">
        <CheckCircle2 size={28} aria-hidden="true" />
        <strong>Hãy kiểm tra hộp thư của bạn.</strong>
        <p>
          Nếu email thuộc một tài khoản LIVENTO, hướng dẫn đặt lại mật khẩu sẽ được gửi đến địa chỉ
          đó.
        </p>
        <Link className="button button-secondary button-large" href={routePaths.login}>
          Về trang đăng nhập
        </Link>
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <label className="field">
        <span>Email tài khoản</span>
        <input
          type="email"
          value={email}
          required
          autoComplete="email"
          inputMode="email"
          placeholder="ten@doanhnghiep.vn"
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      {error && (
        <p className="form-message form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="button button-primary button-large auth-submit"
        type="submit"
        disabled={busy}
      >
        {busy ? (
          <LoaderCircle className="spin" size={18} aria-hidden="true" />
        ) : (
          <ArrowRight size={18} aria-hidden="true" />
        )}
        {busy ? "Đang gửi yêu cầu" : "Gửi hướng dẫn"}
      </button>
    </form>
  );
}
