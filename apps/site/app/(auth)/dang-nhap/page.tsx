import { routePaths, safeReturnPath } from "@livento/web-contract";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Đăng nhập" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    returnTo?: string | string[];
    error?: string | string[];
    oauth?: string | string[];
  }>;
}) {
  const query = await searchParams;
  const requested = Array.isArray(query.returnTo) ? query.returnTo[0] : query.returnTo;
  const returnTo = safeReturnPath(requested ?? null);
  const oauthFailed = [query.error].flat()[0] === "oauth_failed";
  const oauthComplete = [query.oauth].flat()[0] === "complete";
  return (
    <AuthShell
      eyebrow="Chào mừng trở lại"
      title="Tiếp tục phòng phát của bạn."
      description="Đăng nhập bằng tài khoản doanh nghiệp để mở các dự án đã lưu."
      footer={
        <p>
          Chưa có tài khoản? <Link href={routePaths.register}>Tạo tài khoản</Link>
        </p>
      }
    >
      <LoginForm returnTo={returnTo} oauthFailed={oauthFailed} oauthComplete={oauthComplete} />
    </AuthShell>
  );
}
