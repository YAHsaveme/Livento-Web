import { BookOpenCheck, Cable, RadioTower, ScanLine } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";

const workflow = [
  {
    step: "01",
    icon: BookOpenCheck,
    title: "Tạo không gian làm việc",
    text: "Đặt tên không gian làm việc. LIVENTO tự chuẩn bị để bạn bắt đầu.",
  },
  {
    step: "02",
    icon: ScanLine,
    title: "Kết nối Facebook",
    text: "Kết nối Facebook và kiểm tra quyền truy cập, điểm phát.",
  },
  {
    step: "03",
    icon: Cable,
    title: "Tạo phiên livestream",
    text: "Chọn một Người dẫn AI, nghe thử giọng nói, thêm sản phẩm và kiểm tra từng phần kịch bản.",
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
