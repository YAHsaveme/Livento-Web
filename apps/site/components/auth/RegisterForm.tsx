"use client";

import {
  meetsServerPasswordRule,
  passwordRuleMessage,
  passwordStrength,
  readableAuthError,
  routePaths,
  validateEmail,
} from "@livento/web-contract";
import { ArrowRight, CheckCircle2, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { register } from "@/lib/api";
import { PasswordField } from "./PasswordField";

export function RegisterForm() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const strength = passwordStrength(password);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (fullName.trim().length < 2) return setError("Hãy nhập tên người phụ trách.");
    if (!validateEmail(email)) return setError("Hãy nhập một địa chỉ email hợp lệ.");
    if (!meetsServerPasswordRule(password)) return setError(passwordRuleMessage);
    if (!accepted) return setError("Bạn cần đồng ý Điều khoản và Chính sách bảo mật.");
    setBusy(true);
    setError("");
    try {
      await register(email, password, fullName);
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
        <strong>Tài khoản đã được tạo.</strong>
        <p>Đăng nhập và xác minh email để mở không gian làm việc.</p>
        <Link className="button button-primary button-large" href={routePaths.login}>
          Đăng nhập ngay
        </Link>
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <label className="field">
        <span>Họ và tên</span>
        <input
          value={fullName}
          required
          autoComplete="name"
          placeholder="Nguyễn Minh Anh"
          onChange={(event) => setFullName(event.target.value)}
        />
      </label>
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
      <PasswordField
        label="Mật khẩu"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        hint={passwordRuleMessage}
      />
      <div className="password-meter" aria-label={`Mức bảo mật ${strength} trên 4`}>
        {[1, 2, 3, 4].map((level) => (
          <span key={level} className={strength >= level ? "active" : ""} />
        ))}
      </div>
      <label className="check-field">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(event) => setAccepted(event.target.checked)}
        />
        <span>
          Tôi đồng ý <Link href={routePaths.terms}>Điều khoản</Link> và{" "}
          <Link href={routePaths.privacy}>Chính sách bảo mật</Link>, phiên bản 2026-10-21.
        </span>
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
        {busy ? "Đang tạo tài khoản" : "Tạo tài khoản"}
      </button>
    </form>
  );
}
