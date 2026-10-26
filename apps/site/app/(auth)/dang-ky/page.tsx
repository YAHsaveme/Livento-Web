import { routePaths } from "@livento/web-contract";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata: Metadata = { title: "Tạo tài khoản" };

export default function RegisterPage() {
  return (
    <AuthShell
      eyebrow="Bắt đầu với LIVENTO"
      title="Tạo không gian vận hành đầu tiên."
      description="Chỉ cần thông tin người phụ trách. Người dẫn AI, media và kênh phát được thiết lập sau trong Studio."
      footer={
        <p>
          Đã có tài khoản? <Link href={routePaths.login}>Đăng nhập</Link>
        </p>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
