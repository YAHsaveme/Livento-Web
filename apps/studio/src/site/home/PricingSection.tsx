import { publicMinutePacks } from "@livento/web-contract";
const number = new Intl.NumberFormat("vi-VN");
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
        <div className="minute-pack-grid">
          {publicMinutePacks.map((pack) => (
            <article key={pack.code} className="minute-pack">
              <h3>{pack.name}</h3>
              <p className="minute-pack-amount">
                {number.format(pack.minutes)} <span>phút</span>
              </p>
              <strong className="minute-pack-price">{number.format(pack.priceVnd)}đ</strong>
              <p>Có hạn {pack.validityLabel}</p>
              <a
                className="site-button site-button-outline"
                href={"/thanh-toan?plan=" + pack.code}
                aria-label={"Chọn gói " + pack.minutes + " phút"}
              >
                Chọn {number.format(pack.minutes)} phút
              </a>
            </article>
          ))}
        </div>
        <p className="pricing-terms">
          Phút còn dư hết hạn cùng gói, không cộng dồn và không hoàn tiền. Dùng thử 10 phút do quản
          trị cấp, mặc định có hạn 14 ngày; không có thanh toán Free. Quyền lợi hiện có được giữ
          nguyên.
        </p>
      </div>
    </section>
  );
}
