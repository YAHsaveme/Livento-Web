import { ArrowRight, CalendarCheck, Database, Languages, ShieldCheck } from "lucide-react";
import type { CSSProperties } from "react";
import marketplaceImage from "../../../assets/livento-kol-marketplace.webp";
import { SectionHeading } from "../components/SectionHeading";
import { SiteFrame } from "../components/SiteFrame";
import { FinalCTA } from "../home/FinalCTA";
import { useDocumentTitle } from "../useDocumentTitle";

export function MarketplacePage() {
  useDocumentTitle(
    "Kho Người dẫn AI LIVENTO - Xây người dẫn theo thương hiệu",
    "Xây dựng Người dẫn AI từ dữ liệu, giọng nói, phong cách và chính sách đã được doanh nghiệp phê duyệt.",
  );
  const style = { "--subpage-image": `url(${marketplaceImage})` } as CSSProperties;

  return (
    <SiteFrame>
      <section className="subpage-hero marketplace-page-hero" style={style}>
        <div className="site-container subpage-hero-inner">
          <span className="site-eyebrow">Kho Người dẫn AI LIVENTO</span>
          <h1>Xây người dẫn đúng với thương hiệu</h1>
          <p>
            LIVENTO chỉ công bố Người dẫn AI sau khi dữ liệu, quyền sử dụng, giọng nói và chính sách
            vận hành đã được kiểm định.
          </p>
          <div>
            <a className="site-button site-button-primary site-button-large" href="/lien-he">
              Yêu cầu tư vấn <ArrowRight size={18} />
            </a>
          </div>
        </div>
      </section>
      <section className="marketplace-values">
        <div className="site-container marketplace-value-grid">
          <span>
            <Database size={19} /> Dữ liệu đã xác nhận
          </span>
          <span>
            <Languages size={19} /> Cấu hình giọng tiếng Việt
          </span>
          <span>
            <CalendarCheck size={19} /> Lịch theo chiến dịch
          </span>
          <span>
            <ShieldCheck size={19} /> Kiểm định trước công bố
          </span>
        </div>
      </section>
      <section className="site-section talent-section" id="danh-sach-kol">
        <div className="site-container">
          <SectionHeading
            eyebrow="Hồ sơ đã phê duyệt"
            title="Hồ sơ được quản lý tập trung tại LIVENTO"
            description="Danh sách chỉ xuất hiện sau khi đội LIVENTO hoàn tất kiểm định và sẵn sàng phục vụ khách hàng."
          />
          <div className="marketplace-empty">
            <Database size={28} />
            <div>
              <h2>Chưa có hồ sơ Người dẫn AI được công bố</h2>
              <p>
                Khách hàng có thể gửi yêu cầu để xây hồ sơ riêng theo dữ liệu và nhận diện thương
                hiệu.
              </p>
            </div>
            <a className="site-button site-button-outline" href="/lien-he">
              Liên hệ LIVENTO <ArrowRight size={17} />
            </a>
          </div>
        </div>
      </section>
      <FinalCTA />
    </SiteFrame>
  );
}
