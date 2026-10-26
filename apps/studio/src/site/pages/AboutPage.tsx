import { HeartHandshake, LockKeyhole, Scale, Target } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";
import { SiteFrame } from "../components/SiteFrame";
import { FinalCTA } from "../home/FinalCTA";
import { useDocumentTitle } from "../useDocumentTitle";

const values = [
  {
    icon: Target,
    title: "Hiệu quả có thể đo",
    text: "Một Người dẫn AI chỉ có giá trị khi giúp đội ngũ bán hàng vận hành tốt hơn và hiểu rõ chi phí.",
  },
  {
    icon: LockKeyhole,
    title: "Bảo vệ dữ liệu doanh nghiệp",
    text: "Tài khoản nền tảng, dữ liệu sản phẩm và thông tin của từng doanh nghiệp luôn được bảo vệ riêng biệt.",
  },
  {
    icon: Scale,
    title: "AI có giới hạn rõ ràng",
    text: "Không tự tạo giá, tồn kho, ưu đãi hoặc thông tin nhạy cảm khi nguồn dữ liệu chưa được xác nhận.",
  },
  {
    icon: HeartHandshake,
    title: "Thiết kế cho người Việt",
    text: "Ngôn ngữ, quy trình, vai trò và hỗ trợ được xây quanh đội vận hành tại Việt Nam.",
  },
];

export function AboutPage() {
  useDocumentTitle(
    "Về LIVENTO - Người dẫn AI livestream có trách nhiệm",
    "LIVENTO xây nền tảng Người dẫn AI livestream an toàn, minh bạch và phù hợp với doanh nghiệp Việt Nam.",
  );
  return (
    <SiteFrame>
      <section className="about-hero">
        <div className="site-container about-hero-inner">
          <span className="site-eyebrow">Về LIVENTO</span>
          <h1>Đưa AI vào livestream theo cách doanh nghiệp có thể tin cậy.</h1>
          <p>
            Chúng tôi xây nền tảng để Người dẫn AI làm việc cùng đội ngũ, sử dụng dữ liệu đúng, có
            giới hạn rõ ràng và luôn nằm trong tầm kiểm soát.
          </p>
        </div>
      </section>
      <section className="site-section about-story">
        <div className="site-container about-story-grid">
          <SectionHeading
            eyebrow="Sứ mệnh"
            title="Biến livestream AI thành một năng lực vận hành, không phải màn trình diễn"
          />
          <div>
            <p>
              LIVENTO bắt đầu từ một câu hỏi thực tế: làm thế nào để nhà bán lẻ và doanh nghiệp có
              thể livestream nhiều hơn mà vẫn giữ chất lượng thương hiệu, độ chính xác sản phẩm và
              chi phí trong tầm kiểm soát?
            </p>
            <p>
              Câu trả lời của chúng tôi là một nền tảng hợp nhất Người dẫn AI, kênh phát, kiểm
              duyệt, sản phẩm, ngân sách và báo cáo.
            </p>
          </div>
        </div>
      </section>
      <section className="site-section values-section">
        <div className="site-container">
          <SectionHeading eyebrow="Nguyên tắc" title="Bốn điều LIVENTO không thỏa hiệp" />
          <div className="values-grid">
            {values.map((value) => {
              const Icon = value.icon;
              return (
                <article key={value.title}>
                  <Icon size={24} />
                  <h2>{value.title}</h2>
                  <p>{value.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>
      <FinalCTA />
    </SiteFrame>
  );
}
