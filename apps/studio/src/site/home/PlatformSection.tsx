import { CheckCircle2 } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";

export function PlatformSection() {
  return (
    <section className="site-section platform-band">
      <div className="site-container">
        <SectionHeading
          eyebrow="Facebook Live"
          title="Chuẩn bị phiên Facebook Live có kiểm soát"
          description="Kết nối Facebook, kiểm tra quyền truy cập và điểm phát trước khi lên sóng. Các nền tảng khác chưa được công bố là khả dụng."
        />
        <div className="platform-name-grid">
          <span>
            <CheckCircle2 size={16} aria-hidden="true" /> Facebook Live
          </span>
        </div>
      </div>
    </section>
  );
}
