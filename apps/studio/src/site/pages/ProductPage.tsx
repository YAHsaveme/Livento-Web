import {
  ArrowRight,
  Bot,
  CircleDollarSign,
  Gauge,
  MessagesSquare,
  Radio,
  Router,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { CSSProperties } from "react";
import heroImage from "../../../assets/livento-hero-kol.webp";
import { SectionHeading } from "../components/SectionHeading";
import { SiteFrame } from "../components/SiteFrame";
import { FinalCTA } from "../home/FinalCTA";
import { PlatformSection } from "../home/PlatformSection";
import { useDocumentTitle } from "../useDocumentTitle";

const modules = [
  {
    icon: Bot,
    title: "Xây dựng Người dẫn AI",
    text: "Chọn diện mạo, giọng nói, phong cách và kiến thức phù hợp với thương hiệu.",
  },
  {
    icon: Radio,
    title: "Điều hành phiên trực tiếp",
    text: "Quản lý kịch bản, trạng thái phiên, bình luận và nội dung ngay trên một màn hình.",
  },
  {
    icon: Router,
    title: "Kết nối Facebook",
    text: "Kết nối Facebook Live và kiểm tra trạng thái điểm phát trước khi bắt đầu.",
  },
  {
    icon: ShieldCheck,
    title: "Kiểm duyệt nội dung",
    text: "Ngăn nội dung sai chính sách, thông tin chưa xác nhận và dữ liệu nhạy cảm.",
  },
  {
    icon: CircleDollarSign,
    title: "Bảo vệ ngân sách",
    text: "Theo dõi chi phí, đặt mức cảnh báo và chủ động điều chỉnh theo kế hoạch.",
  },
  {
    icon: Gauge,
    title: "Báo cáo hiệu quả",
    text: "Theo dõi người xem, tương tác, chi phí và kết quả của từng phiên bán hàng.",
  },
];

export function ProductPage() {
  useDocumentTitle(
    "Nền tảng LIVENTO - Quản lý Người dẫn AI livestream",
    "Khám phá nền tảng Người dẫn AI livestream gồm người dẫn, điều hành trực tiếp, kiểm duyệt, Facebook Live, ngân sách và báo cáo.",
  );
  const style = { "--subpage-image": `url(${heroImage})` } as CSSProperties;

  return (
    <SiteFrame>
      <section className="subpage-hero product-page-hero" style={style}>
        <div className="site-container subpage-hero-inner">
          <span className="site-eyebrow">Nền tảng LIVENTO</span>
          <h1>Nền tảng quản lý Người dẫn AI livestream</h1>
          <p>
            Từ dữ liệu sản phẩm đến phản hồi trực tiếp, mọi bước đều có kiểm soát, đo lường và người
            chịu trách nhiệm.
          </p>
          <div>
            <a className="site-button site-button-primary site-button-large" href="/dang-ky">
              Tạo tài khoản <ArrowRight size={18} />
            </a>
          </div>
        </div>
      </section>
      <section className="site-section module-section">
        <div className="site-container">
          <SectionHeading
            eyebrow="Công cụ dành cho doanh nghiệp"
            title="Đủ công cụ cho cả đội nội dung, vận hành và quản lý"
            description="Mọi bộ phận cùng làm việc tại một nơi, với quyền truy cập phù hợp và lịch sử hoạt động rõ ràng."
          />
          <div className="module-grid">
            {modules.map((module) => {
              const Icon = module.icon;
              return (
                <article key={module.title}>
                  <Icon size={24} />
                  <h2>{module.title}</h2>
                  <p>{module.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>
      <section className="site-section product-role-band">
        <div className="site-container">
          <SectionHeading
            eyebrow="Thiết kế cho đội ngũ"
            title="Mỗi vai trò nhìn thấy đúng việc cần làm"
          />
          <div className="role-grid">
            <article>
              <Users size={22} />
              <strong>Quản trị không gian làm việc</strong>
              <p>
                Quản lý thành viên, quyền sử dụng, hạn mức, kết nối nền tảng và lịch sử hoạt động.
              </p>
            </article>
            <article>
              <MessagesSquare size={22} />
              <strong>Đội nội dung</strong>
              <p>Kịch bản, sản phẩm, phong cách Người dẫn AI và quy trình phê duyệt nội dung.</p>
            </article>
            <article>
              <Radio size={22} />
              <strong>Đội vận hành trực tiếp</strong>
              <p>
                Điều khiển phiên, theo dõi bình luận, nhận cảnh báo và xử lý tình huống kịp thời.
              </p>
            </article>
          </div>
        </div>
      </section>
      <PlatformSection />
      <FinalCTA />
    </SiteFrame>
  );
}
