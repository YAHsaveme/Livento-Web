import { ArrowRight, CalendarDays } from "lucide-react";

export function FinalCTA() {
  return (
    <section className="final-cta">
      <div className="site-container final-cta-inner">
        <div>
          <span className="site-eyebrow">Bắt đầu với LIVENTO</span>
          <h2>Đưa Ng??i d?n AI đầu tiên của bạn lên sóng.</h2>
        </div>
        <p>
          Tạo không gian quản lý cho doanh nghiệp hoặc trao đổi cùng đội LIVENTO về mục tiêu bán
          hàng, kênh phát và ngân sách phù hợp.
        </p>
        <div>
          <a className="site-button site-button-primary site-button-large" href="/dang-ky">
            Tạo tài khoản <ArrowRight size={18} />
          </a>
          <a className="site-button site-button-outline site-button-large" href="/lien-he">
            <CalendarDays size={18} /> Đặt lịch tư vấn
          </a>
        </div>
      </div>
    </section>
  );
}
