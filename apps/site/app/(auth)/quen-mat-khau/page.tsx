import { routePaths } from "@livento/web-contract";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export const metadata: Metadata = { title: "Khôi phục mật khẩu" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      eyebrow="Khôi phục quyền truy cập"
      title="Nhận hướng dẫn đặt lại mật khẩu."
      description="Nhập email đã dùng cho LIVENTO. Hệ thống không tiết lộ email có tồn tại hay không."
      footer={
        <p>
          Đã nhớ mật khẩu? <Link href={routePaths.login}>Về đăng nhập</Link>
        </p>
      }
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
