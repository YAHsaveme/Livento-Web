import { ArrowRight, Bot, ChartNoAxesCombined, Radio, ShieldCheck } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";

const capabilities = [
  {
    icon: Bot,
    title: "Xây Người dẫn AI theo thương hiệu",
    text: "Chọn giọng nói, phong cách và cách tư vấn phù hợp với thương hiệu của bạn.",
  },
  {
    icon: Radio,
    title: "Điều khiển phiên live tập trung",
    text: "Theo dõi nội dung, bình luận và trạng thái phát ngay trên một màn hình.",
  },
  {
    icon: ShieldCheck,
    title: "An toàn trước khi lên sóng",
    text: "Kiểm tra kịch bản và thông tin sản phẩm. Theo dõi trạng thái phản hồi khi phiên đang chạy.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Hiểu hiệu quả từng phút",
    text: "Theo dõi người xem, tương tác, chi phí và ngân sách của từng không gian làm việc.",
  },
];

export function ProductOverview({ productHref = "/san-pham" }: { productHref?: string }) {
  return (
    <section className="site-section product-overview" id="san-pham">
      <div className="site-container">
        <SectionHeading
          eyebrow="Nền tảng vận hành"
          title="Một nơi quản lý toàn bộ livestream AI"
          description="LIVENTO kết nối sản phẩm, Người dẫn AI, kênh bán và đội ngũ của bạn trong một quy trình rõ ràng."
          action={
            <a className="site-text-link" href={productHref}>
              Khám phá sản phẩm <ArrowRight size={16} />
            </a>
          }
        />
        <div className="product-layout">
          <div className="capability-list">
            {capabilities.map((item) => {
              const Icon = item.icon;
              return (
                <article className="capability-item" key={item.title}>
                  <span>
                    <Icon size={21} />
                  </span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="product-console" aria-label="Bản xem trước trung tâm điều hành LIVENTO">
            <div className="console-topline">
              <span>Giao diện minh họa</span>
              <strong>Chưa chọn phiên</strong>
            </div>
            <div className="console-preview">
              <div className="console-host">
                <span>Nội dung phiên</span>
                <strong>Người dẫn AI của không gian làm việc</strong>
                <small>Nội dung hiển thị khi phiên được kết nối</small>
              </div>
              <div className="console-audience">
                <strong>--</strong>
                <span>Người xem</span>
              </div>
            </div>
            <div className="console-metrics">
              <div>
                <span>Tốc độ phản hồi</span>
                <strong>--</strong>
              </div>
              <div>
                <span>Kiểm duyệt</span>
                <strong>Chờ dữ liệu</strong>
              </div>
              <div>
                <span>Chi phí</span>
                <strong>Đang chờ số liệu</strong>
              </div>
            </div>
            <div className="console-message">
              <span>Bình luận khách hàng</span>
              <p>Chưa có bình luận trong phiên được chọn.</p>
              <small>Kiểm tra thông tin sản phẩm và câu trả lời của AI trước khi sử dụng.</small>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
