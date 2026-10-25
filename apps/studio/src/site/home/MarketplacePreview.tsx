import { ArrowRight, CalendarClock, Database, Mic2, ShieldCheck } from "lucide-react";
import marketplaceImage from "../../../assets/livento-kol-marketplace.webp";
import { SectionHeading } from "../components/SectionHeading";

const profileCapabilities = [
  {
    icon: Database,
    title: "Dữ liệu thương hiệu",
    detail: "Sản phẩm, nội dung được phép và quy tắc trả lời",
  },
  {
    icon: Mic2,
    title: "Giọng nói và phong cách",
    detail: "Cấu hình theo hồ sơ đã được doanh nghiệp phê duyệt",
  },
  {
    icon: ShieldCheck,
    title: "Kiểm định trước công bố",
    detail: "Chỉ hồ sơ đã duyệt mới xuất hiện trong kho Ng??i d?n AI",
  },
];

export function MarketplacePreview() {
  return (
    <section className="site-section marketplace-section">
      <div className="site-container">
        <SectionHeading
          eyebrow="Kho Ng??i d?n AI"
          title="Xây người dẫn phù hợp với từng ngành hàng"
          description="Mỗi Ng??i d?n AI được cấu hình theo dữ liệu, nhận diện và nguyên tắc phản hồi đã được doanh nghiệp phê duyệt."
          action={
            <a className="site-text-link" href="/kol-ai">
              Xem kho Ng??i d?n AI <ArrowRight size={16} />
            </a>
          }
        />
        <div className="marketplace-layout">
          <figure className="marketplace-visual">
            <img
              src={marketplaceImage}
              alt="Hình ảnh minh họa quy trình xây dựng Ng??i d?n AI trong studio LIVENTO"
            />
            <figcaption>
              <CalendarClock size={17} /> Hình ảnh minh họa quy trình xây Ng??i d?n AI
            </figcaption>
          </figure>
          <div className="host-list">
            {profileCapabilities.map((capability, index) => {
              const Icon = capability.icon;
              return (
                <a className="host-row" href="/kol-ai" key={capability.title}>
                  <span className={`host-index host-index-${index + 1}`}>
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span>
                    <strong>
                      {capability.title} <Icon size={15} />
                    </strong>
                    <small>{capability.detail}</small>
                  </span>
                  <span>
                    <strong>Hồ sơ được phê duyệt</strong>
                    <small>Dữ liệu đã được xác nhận</small>
                  </span>
                  <ArrowRight size={18} />
                </a>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
