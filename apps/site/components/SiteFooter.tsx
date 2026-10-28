import { footerNavigation, liventoBrand, routePaths } from "@livento/web-contract";
import { Mail, PhoneCall } from "lucide-react";
import Link from "next/link";
import { Brand } from "./Brand";
import { migrationHref } from "@/lib/legacy";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell-container footer-grid">
        <div className="footer-intro">
          <Brand inverse />
          <p>
            Nền tảng vận hành Người dẫn AI livestream cho doanh nghiệp Việt, từ chuẩn bị nội dung
            đến kiểm tra và phát trên Facebook Live.
          </p>
          <a href={liventoBrand.support.hotlineHref}>
            <PhoneCall size={16} aria-hidden="true" /> Hotline {liventoBrand.support.hotlineLabel}
          </a>
          <a href={`mailto:${liventoBrand.support.email}`}>
            <Mail size={16} aria-hidden="true" /> {liventoBrand.support.email}
          </a>
        </div>
        {footerNavigation.map((group) => (
          <div className="footer-column" key={group.title}>
            <strong>{group.title}</strong>
            {group.links.map((link) => (
              <Link key={link.label} href={migrationHref(link.href)}>
                {link.label}
              </Link>
            ))}
          </div>
        ))}
      </div>
      <div className="shell-container footer-bottom">
        <span>Bản quyền 2026 LIVENTO. Bảo lưu mọi quyền.</span>
        <Link href={migrationHref(routePaths.contact)}>Hỗ trợ doanh nghiệp</Link>
      </div>
    </footer>
  );
}
