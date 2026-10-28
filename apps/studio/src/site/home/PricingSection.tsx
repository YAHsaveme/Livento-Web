import { TopupPacks } from "../../customer/TopupPacks";
export function PricingSection() {
  return (
    <section className="site-section pricing-section" id="bang-gia" aria-labelledby="pricing-title">
      <div className="site-container">
        <div className="section-heading">
          <div>
            <h2 id="pricing-title">Chọn phút live theo lịch bán hàng.</h2>
            <p>
              1 credit = 1 phút livestream AI được tính phí. Mỗi gói có hạn riêng kể từ thanh toán
              thành công.
            </p>
          </div>
        </div>
        <TopupPacks />
        <p className="pricing-terms">
          Phút còn dư hết hạn cùng gói, không cộng dồn và không hoàn tiền. Dùng thử 10 phút do quản
          trị cấp, mặc định có hạn 14 ngày; không có thanh toán Free. Quyền lợi hiện có được giữ
          nguyên.
        </p>
      </div>
    </section>
  );
}
