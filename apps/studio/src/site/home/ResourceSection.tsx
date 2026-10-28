import { ArrowUpRight, BookOpen, FileCheck2, Headphones } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";

const resources = [
  {
    icon: BookOpen,
    type: "Hướng dẫn",
    title: "Chuẩn bị dữ liệu sản phẩm cho Người dẫn AI",
    text: "Danh sách hướng dẫn giúp Người dẫn AI tư vấn đúng giá, tồn kho và thông tin đã được xác nhận.",
  },
  {
    icon: FileCheck2,
    type: "Vận hành",
    title: "Thiết kế quy trình kiểm duyệt livestream",
    text: "Phân công người phụ trách, quy tắc duyệt và phương án xử lý tình huống trực tiếp.",
  },
  {
    icon: Headphones,
    type: "Chuyên gia",
    title: "Đánh giá mức sẵn sàng của doanh nghiệp",
    text: "Trao đổi cùng đội LIVENTO về nền tảng, nội dung và ngân sách.",
  },
];

export function ResourceSection({
  helpHref = "/tro-giup",
  contactHref = "/lien-he",
}: {
  helpHref?: string;
  contactHref?: string;
}) {
  return (
    <section className="site-section resource-section" id="tai-nguyen">
      <div className="site-container">
        <SectionHeading
          eyebrow="Tài nguyên"
          title="Kiến thức để vận hành livestream AI có trách nhiệm"
        />
        <div className="resource-grid">
          {resources.map((resource) => {
            const Icon = resource.icon;
            return (
              <a
                href={resource.type === "Chuyên gia" ? contactHref : helpHref}
                key={resource.title}
              >
                <Icon size={24} />
                <span>{resource.type}</span>
                <h3>{resource.title}</h3>
                <p>{resource.text}</p>
                <ArrowUpRight size={18} />
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}
