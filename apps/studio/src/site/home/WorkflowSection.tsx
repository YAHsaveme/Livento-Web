import { BookOpenCheck, Cable, RadioTower, ScanLine } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";

const workflow = [
  {
    step: "01",
    icon: BookOpenCheck,
    title: "Nạp dữ liệu thật",
    text: "Sản phẩm, tồn kho, giá, chương trình bán và chính sách thương hiệu.",
  },
  {
    step: "02",
    icon: ScanLine,
    title: "Thiết lập KOL AI",
    text: "Chọn nhân vật, giọng nói, cách xưng hô và giới hạn được phép trả lời.",
  },
  {
    step: "03",
    icon: Cable,
    title: "Kết nối kênh bán",
    text: "Kết nối TikTok, YouTube, Facebook, Shopee Live và các kênh phù hợp.",
  },
  {
    step: "04",
    icon: RadioTower,
    title: "Lên sóng có kiểm soát",
    text: "Theo dõi trực tiếp, duyệt nội dung, kiểm soát ngân sách và đo hiệu quả.",
  },
];

export function WorkflowSection() {
  return (
    <section className="site-section workflow-section" id="quy-trinh">
      <div className="site-container">
        <SectionHeading
          eyebrow="Quy trình 4 bước"
          title="Từ dữ liệu sản phẩm đến phiên live đầu tiên"
          description="Không cần ghép nhiều công cụ. LIVENTO hướng dẫn rõ từng bước để đội ngũ dễ phối hợp và kiểm soát."
        />
        <div className="workflow-grid">
          {workflow.map((item) => {
            const Icon = item.icon;
            return (
              <article key={item.step}>
                <span className="workflow-step">{item.step}</span>
                <Icon size={24} />
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
