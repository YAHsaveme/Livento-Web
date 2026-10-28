import { routePaths } from "@livento/web-contract";
import { ArrowLeft, LockKeyhole, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import authImage from "../../../studio/assets/livento-hero-kol.webp";
import { Brand } from "../Brand";
import { CspImage } from "../CspImage";
import { migrationHref } from "@/lib/legacy";

export function AuthShell({
  eyebrow,
  title,
  description,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <main className="auth-root">
      <section className="auth-visual" aria-label="Không gian vận hành LIVENTO">
        <CspImage
          src={authImage}
          alt="Người dẫn AI trong phòng phát LIVENTO"
          fill
          loading="eager"
          sizes="(max-width: 860px) 100vw, 50vw"
        />
        <div className="auth-visual-shade" aria-hidden="true" />
        <div className="auth-visual-brand">
          <Brand inverse />
        </div>
        <div className="auth-visual-copy">
          <span className="eyebrow">Nền tảng Người dẫn AI cho doanh nghiệp Việt</span>
          <h2>Một phòng điều phối cho toàn bộ hoạt động livestream.</h2>
          <p>Quản lý Người dẫn AI, media, kênh phát và kiểm duyệt tại một nơi.</p>
          <div className="auth-trust-row">
            <span>
              <ShieldCheck size={17} aria-hidden="true" /> Phân quyền theo không gian
            </span>
            <span>
              <LockKeyhole size={17} aria-hidden="true" /> Token không lưu trên trình duyệt
            </span>
          </div>
        </div>
      </section>
      <section className="auth-panel">
        <Link className="auth-back-link" href={routePaths.home}>
          <ArrowLeft size={17} aria-hidden="true" /> Về trang chủ
        </Link>
        <div className="auth-form-wrap">
          <span className="eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p className="auth-description">{description}</p>
          {children}
          <div className="auth-footer">{footer}</div>
        </div>
        <div className="auth-legal-links">
          <Link href={migrationHref(routePaths.privacy)}>Bảo mật</Link>
          <Link href={migrationHref(routePaths.terms)}>Điều khoản</Link>
          <span>Bản quyền 2026 LIVENTO</span>
        </div>
      </section>
    </main>
  );
}
