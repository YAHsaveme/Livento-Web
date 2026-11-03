import type { ReactNode } from "react";
import heroImage from "../../../assets/livento-hero-kol.webp";
import { Brand } from "../components/Brand";

type AuthShellProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
};

export function AuthShell({ eyebrow, title, description, children, footer }: AuthShellProps) {
  return (
    <main className="auth-root">
      <section className="auth-visual" style={{ backgroundImage: `url(${heroImage})` }}>
        <Brand inverse />
        <div>
          <span className="site-eyebrow">Nền tảng Người dẫn AI cho doanh nghiệp Việt</span>
          <h2>Một control room cho toàn bộ hoạt động livestream.</h2>
          <p>Quản lý Người dẫn AI, sản phẩm, kênh phát, kiểm duyệt và ngân sách tại một nơi.</p>
        </div>
        <small>Token nền tảng và dữ liệu nhạy cảm không bao giờ được đưa xuống giao diện.</small>
      </section>
      <section className="auth-panel">
        <div className="auth-panel-brand">
          <Brand compact />
        </div>
        <a className="auth-back-link" href="/">
          Về trang chủ
        </a>
        <div className="auth-form-wrap">
          <span className="site-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p className="auth-description">{description}</p>
          {children}
          <div className="auth-footer">{footer}</div>
        </div>
        <div className="auth-legal-links">
          <a href="/bao-mat">Bảo mật</a>
          <a href="/dieu-khoan">Điều khoản</a>
          <span>Bản quyền 2026 LIVENTO</span>
        </div>
      </section>
    </main>
  );
}
