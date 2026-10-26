import { footerNavigation, liventoBrand, routePaths } from "@livento/web-contract";
import { ArrowUpRight, Mail, MessageSquareText, PhoneCall } from "lucide-react";
import { Brand } from "./Brand";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-container footer-grid">
        <div className="footer-intro">
          <Brand inverse />
          <p>
            Nền tảng vận hành Người dẫn AI livestream cho doanh nghiệp Việt Nam, từ nội dung đến
            kiểm duyệt và doanh thu.
          </p>
          <a href={routePaths.contact}>
            <MessageSquareText size={16} /> Gửi yêu cầu cho LIVENTO
          </a>
          <a href={liventoBrand.support.hotlineHref}>
            <PhoneCall size={16} aria-hidden="true" /> Hotline: {liventoBrand.support.hotlineLabel}
          </a>
          <a href={`mailto:${liventoBrand.support.email}`}>
            <Mail size={16} aria-hidden="true" /> {liventoBrand.support.email}
          </a>
        </div>
        {footerNavigation.map((group) => (
          <div className="footer-column" key={group.title}>
            <strong>{group.title}</strong>
            {group.links.map((link) => (
              <a key={link.label} href={link.href}>
                {link.label}
                {link.href.startsWith("http") && <ArrowUpRight size={13} />}
              </a>
            ))}
          </div>
        ))}
      </div>
      <div className="site-container footer-bottom">
        <span>Bản quyền 2026 LIVENTO. Bảo lưu mọi quyền.</span>
        <span>Người dẫn AI vận hành có kiểm soát, minh bạch và an toàn.</span>
      </div>
    </footer>
  );
}
