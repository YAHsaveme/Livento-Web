import { marketingPlatforms, routePaths } from "@livento/web-contract";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Clapperboard,
  MessageSquareText,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import heroImage from "../../../studio/assets/livento-ai-broadcast-hero.webp";
import { CspImage } from "@/components/CspImage";
import { migrationHref } from "@/lib/legacy";
import { PlanCredits } from "@/components/PlanCredits";

export const metadata: Metadata = {
  title: "Người dẫn AI Livestream cho doanh nghiệp Việt",
  description:
    "Chọn Người dẫn AI, chuẩn bị media, kết nối kênh và vận hành livestream trong một Studio được hướng dẫn từng bước.",
};

const workflow = [
  {
    icon: Clapperboard,
    title: "Mở dự án",
    body: "Tiếp tục phiên đã lưu hoặc bắt đầu một phiên mới.",
  },
  {
    icon: Users,
    title: "Chọn Người dẫn AI",
    body: "Sắp đội hình từ một đến bốn người dẫn cho đúng nội dung.",
  },
  {
    icon: SlidersHorizontal,
    title: "Duyệt bố cục",
    body: "Thêm background, video, audio và xem trước khung phát.",
  },
  {
    icon: Radio,
    title: "Kết nối kênh",
    body: "Kiểm tra đích phát và bình luận trước khi lên sóng.",
  },
] as const;

export default function HomePage() {
  return (
    <main>
      <div
        hidden
        aria-hidden="true"
        dangerouslySetInnerHTML={{
          __html:
            "<!-- THESIS: Một khung phát có chiều sâu chứng minh Người dẫn AI đang được vận hành, không dùng hero công nghệ chung chung. OWN-WORLD: Navy phòng phát, cyan hiếm, panel 16px và hình KOL thật. STORY: Hiểu sản phẩm, thấy quy trình, mở Studio. FIRST VIEWPORT: Thông điệp và CTA bên trái, khung phát mẫu bên phải. FORM: Asymmetric split trong hệ Guided Broadcast Room hiện có. -->",
        }}
      />
      <section className="hero-section">
        <div className="shell-container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">LIVENTO AI LIVE COMMERCE</span>
            <h1>Người dẫn AI lên sóng. Đội ngũ của bạn giữ quyền kiểm soát.</h1>
            <p>
              Chuẩn bị nội dung, chọn Người dẫn AI và vận hành nhiều kênh trong một Studio được
              hướng dẫn từng bước.
            </p>
            <div className="hero-actions">
              <Link className="button button-primary button-large" href={routePaths.studio}>
                Mở Studio <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link className="button button-secondary button-large" href="#quy-trinh">
                Xem cách hoạt động
              </Link>
            </div>
            <div className="hero-assurances" aria-label="Cam kết vận hành">
              <span>
                <ShieldCheck size={17} aria-hidden="true" /> Bình luận qua kiểm duyệt trước AI
              </span>
              <span>
                <BadgeCheck size={17} aria-hidden="true" /> Xem trước trước khi phát
              </span>
            </div>
          </div>
          <figure className="broadcast-frame">
            <div className="broadcast-frame-bar">
              <span>
                <Radio size={15} aria-hidden="true" /> Tín hiệu mẫu
              </span>
              <small>Khung dọc 9:16</small>
            </div>
            <div className="broadcast-visual">
              <CspImage
                src={heroImage}
                alt="Minh họa Người dẫn AI trong khung phát LIVENTO"
                fill
                sizes="(max-width: 900px) 92vw, 44vw"
              />
              <div className="broadcast-caption">
                <strong>Người dẫn AI chính</strong>
                <span>Nội dung và media đã sẵn sàng</span>
              </div>
            </div>
            <figcaption>
              Minh họa giao diện vận hành, không phải một phiên đang phát thật.
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="proof-band" aria-label="Năng lực kiểm soát">
        <div className="shell-container proof-grid">
          <span>
            <ShieldCheck size={21} aria-hidden="true" />
            <strong>Kiểm duyệt đầu vào</strong>
            <small>Bình luận được chuẩn hóa trước khi tới Người dẫn AI.</small>
          </span>
          <span>
            <MessageSquareText size={21} aria-hidden="true" />
            <strong>Hội thoại hợp nhất</strong>
            <small>Theo dõi comment từ các kênh đã được cấp quyền.</small>
          </span>
          <span>
            <Clapperboard size={21} aria-hidden="true" />
            <strong>Dự án tái sử dụng</strong>
            <small>Giữ Người dẫn AI, media, kịch bản và bố cục để chỉnh tiếp.</small>
          </span>
        </div>
      </section>

      <section className="workflow-section" id="quy-trinh">
        <div className="shell-container">
          <div className="section-heading">
            <h2>Mỗi màn hình chỉ yêu cầu một quyết định chính.</h2>
            <p>
              LIVENTO mở đúng công cụ theo tiến độ, còn cấu hình kỹ thuật được giữ ở khu vực nâng
              cao.
            </p>
          </div>
          <ol className="workflow-grid">
            {workflow.map(({ icon: Icon, title, body }) => (
              <li key={title}>
                <Icon size={22} aria-hidden="true" />
                <strong>{title}</strong>
                <p>{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="platform-section" id="tai-nguyen">
        <div className="shell-container platform-layout">
          <div>
            <h2>Một nơi để chuẩn bị nhiều điểm phát.</h2>
            <p>
              Chỉ những kết nối được nền tảng cho phép mới hoạt động. OBS và encoder ngoài vẫn dùng
              được khi phù hợp.
            </p>
          </div>
          <div className="platform-rail" aria-label="Các kênh được quản lý trong Livento">
            {marketingPlatforms.map((platform) => (
              <span key={platform}>{platform}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="pricing-preview" id="bang-gia">
        <div className="shell-container pricing-preview-inner">
          <div>
            <span className="eyebrow">Chi phí có kiểm soát</span>
            <h2>Chọn số phút và hạn dùng phù hợp.</h2>
            <p>
              Mỗi gói có hạn riêng kể từ thanh toán thành công. Phút hết hạn không được hoàn tiền.
            </p>
          </div>
          <PlanCredits />
          <ul>
            <li>
              <Check size={17} aria-hidden="true" /> Biết rõ quyền lợi trước khi thanh toán
            </li>
            <li>
              <Check size={17} aria-hidden="true" /> Theo dõi mức sử dụng theo không gian
            </li>
            <li>
              <Check size={17} aria-hidden="true" /> Cảnh báo trước khi chạm ngân sách
            </li>
          </ul>
          <Link
            className="button button-secondary button-large"
            href={migrationHref(routePaths.contact)}
          >
            Nhận cấu hình phù hợp
          </Link>
        </div>
      </section>

      <section className="final-cta">
        <div className="shell-container final-cta-inner">
          <div>
            <h2>Bắt đầu từ dự án của bạn.</h2>
            <p>Mở phiên cũ hoặc chọn Người dẫn AI mới trong Studio được hướng dẫn.</p>
          </div>
          <Link className="button button-primary button-large" href={routePaths.studio}>
            Mở Studio <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </main>
  );
}
