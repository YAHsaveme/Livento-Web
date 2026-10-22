"use client";

import { readableAuthError, routePaths, validateEmail } from "@livento/web-contract";
import { ArrowRight, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { login, refreshSession } from "@/lib/api";
import { PasswordField } from "./PasswordField";

export function LoginForm({ returnTo }: { returnTo: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("oauth") !== "complete") return;
    let active = true;
    setBusy(true);
    void refreshSession()
      .then((ok) => {
        if (!active) return;
        if (!ok) throw new Error("Phiên Google đã hết hạn. Vui lòng đăng nhập lại.");
        router.replace(returnTo);
      })
      .catch((e) => {
        if (active) setError(readableAuthError(e));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [returnTo, router]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validateEmail(email)) return setError("Hãy nhập một địa chỉ email hợp lệ.");
    if (!password) return setError("Hãy nhập mật khẩu của bạn.");
    setBusy(true);
    setError("");
    try {
      await login(email, password, remember);
      router.replace(returnTo);
    } catch (caught) {
      setError(readableAuthError(caught));
      setBusy(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <label className="field">
        <span>Email công việc</span>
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
      <PasswordField label="Mật khẩu" value={password} onChange={setPassword} />
      <div className="auth-form-options">
        <label className="check-field">
          <input
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          <span>Duy trì đăng nhập</span>
        </label>
        <Link href={routePaths.forgotPassword}>Quên mật khẩu?</Link>
      </div>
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
        {busy ? "Đang xác thực" : "Đăng nhập"}
      </button>
      <a
        className="button button-secondary button-large auth-google"
        href={`/api/v1/auth/google/login?returnTo=${encodeURIComponent(returnTo)}`}
      >
        Tiếp tục với Google
      </a>
    </form>
  );
}
