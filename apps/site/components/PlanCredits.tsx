import { publicMinutePacks } from "@livento/web-contract";
import { migrationHref } from "@/lib/legacy";
const number = new Intl.NumberFormat("vi-VN");
export function PlanCredits() {
  return (
    <div className="plan-credits">
      <div className="minute-pack-grid">
        {publicMinutePacks.map((pack) => (
          <article className="minute-pack" key={pack.code}>
            <h3>{pack.name}</h3>
            <p className="minute-pack-amount">
              {number.format(pack.minutes)} <span>phút</span>
            </p>
            <strong className="minute-pack-price">{number.format(pack.priceVnd)}đ</strong>
            <p>Có hạn {pack.validityLabel}</p>
            <a
              className="button button-secondary"
              href={migrationHref("/thanh-toan?plan=" + pack.code)}
              aria-label={"Chọn gói " + pack.minutes + " phút"}
            >
              Chọn {number.format(pack.minutes)} phút
            </a>
          </article>
        ))}
      </div>
      <p className="pricing-terms">
        Mỗi gói có hạn riêng từ lúc thanh toán thành công. Phút còn dư hết hạn cùng gói, không cộng
        dồn và không hoàn tiền. Dùng thử 10 phút do quản trị cấp, mặc định có hạn 14 ngày; không có
        thanh toán Free. Quyền lợi hiện có được giữ nguyên.
      </p>
    </div>
  );
}
