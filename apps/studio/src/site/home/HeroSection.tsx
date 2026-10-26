import { ArrowRight, CirclePlay, ShieldCheck, Sparkles } from "lucide-react";
import type { CSSProperties } from "react";
import heroImage from "../../../assets/livento-ai-broadcast-hero.webp";
import { BroadcastDemoCard } from "./BroadcastDemoCard";

export function HeroSection() {
  const style = { "--hero-image": `url(${heroImage})` } as CSSProperties;

  return (
    <section className="marketing-hero" style={style}>
      <div className="site-container hero-inner">
        <div className="hero-copy">
          <span className="hero-status">
            <span /> Nền tảng Người dẫn AI livestream LIVENTO
          </span>
          <h1>LIVENTO</h1>
          <p className="hero-lead">
            Người dẫn AI livestream bán hàng, vận hành như một đội ngũ thật.
          </p>
          <p className="hero-description">
            Tạo doanh nghiệp, kết nối kênh bán rồi tạo phiên livestream với avatar và giọng nói bạn
            chọn.
          </p>
          <div className="hero-actions">
            <a className="site-button site-button-primary site-button-large" href="/dang-ky">
              Tạo tài khoản <ArrowRight size={18} />
            </a>
            <a className="site-button site-button-glass site-button-large" href="/san-pham">
              <CirclePlay size={19} /> Xem nền tảng
            </a>
          </div>
          <div className="hero-assurances" aria-label="Cam kết sản phẩm">
            <span>
              <ShieldCheck size={17} /> Kiểm duyệt trước khi phát
            </span>
            <span>
              <Sparkles size={17} /> Kịch bản theo dữ liệu sản phẩm
            </span>
          </div>
        </div>
        <BroadcastDemoCard />
      </div>
    </section>
  );
}
