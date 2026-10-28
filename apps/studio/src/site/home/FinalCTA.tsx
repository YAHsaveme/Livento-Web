import { ArrowRight, CalendarDays } from "lucide-react";

export function FinalCTA() {
  return (
    <section className="final-cta">
      <div className="site-container final-cta-inner">
        <div>
          <h2>Đưa Người dẫn AI đầu tiên của bạn lên sóng.</h2>
          <p>
            Tạo không gian quản lý cho doanh nghiệp hoặc trao đổi cùng đội LIVENTO về mục tiêu bán
            hàng, kênh phát và ngân sách phù hợp.
          </p>
        </div>
        <div>
          <a className="site-button site-button-primary site-button-large" href="/dang-ky">
            Tạo tài khoản <ArrowRight size={18} />
          </a>
          <a className="site-button site-button-outline site-button-large" href="/lien-he">
            <CalendarDays size={18} aria-hidden="true" /> Liên hệ tư vấn
          </a>
        </div>
      </div>
    </section>
  );
}
