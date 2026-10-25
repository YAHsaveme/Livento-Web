import { TopupPacks } from "../../customer/TopupPacks";
export function PricingSection() {
  return (
    <section className="site-section pricing-section" id="bang-gia">
      <div className="site-container">
        <div className="pricing-intro">
          <div className="pricing-intro-copy">
            <span className="site-eyebrow">Bảng giá LIVENTO</span>
            <h2>Chọn phút live với Người dẫn AI.</h2>
            <p>
              Gói ngày có hạn 24 giờ, gói tuần 7 × 24 giờ, gói tháng 30 × 24 giờ kể từ thanh toán
              thành công.
            </p>
          </div>
        </div>
        <TopupPacks />
      </div>
    </section>
  );
}
