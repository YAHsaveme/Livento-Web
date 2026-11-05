import { ArrowRight } from "lucide-react";
import { PreparationPreview } from "./PreparationPreview";
export function HeroSection() {
  return (
    <section className="marketing-hero" aria-labelledby="home-title">
      <div className="site-container hero-inner">
        <div className="hero-copy">
          <h1 id="home-title">Người dẫn AI cho phiên live Facebook.</h1>
          <p className="hero-description">
            Chuẩn bị sản phẩm, giọng nói và kịch bản trước khi phát trong LIVENTO Studio.
          </p>
          <div className="hero-actions">
            <a className="site-button site-button-primary site-button-large" href="/dang-ky">
              Tạo tài khoản <ArrowRight size={18} aria-hidden="true" />
            </a>
            <a className="site-button site-button-outline site-button-large" href="#quy-trinh">
              Xem cách hoạt động
            </a>
          </div>
          <p className="hero-price-note">
            Xem giá, số phút và hạn dùng của từng gói trước khi thanh toán.
          </p>
        </div>
        <div className="hero-product-stage">
          <PreparationPreview />
        </div>
      </div>
    </section>
  );
}
