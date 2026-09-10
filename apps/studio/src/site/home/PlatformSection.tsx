import { marketingPlatforms } from "@livento/web-contract";
import { CheckCircle2 } from "lucide-react";
import { SectionHeading } from "../components/SectionHeading";

export function PlatformSection() {
  return (
    <section className="site-section platform-band">
      <div className="site-container">
        <SectionHeading
          eyebrow="Đa nền tảng"
          title="Quản lý nhiều kênh bán tại một nơi"
          description="LIVENTO giúp đội ngũ theo dõi các kênh thống nhất. Chỉ những kết nối đã được nền tảng cho phép mới có thể hoạt động."
        />
        <div className="platform-name-grid">
          {marketingPlatforms.map((platform) => (
            <span key={platform}>
              <CheckCircle2 size={16} /> {platform}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
