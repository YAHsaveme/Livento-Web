const packs = [
  { code: "day-30m", name: "Gói 1 ngày", minutes: 30, price: 49000, hours: 24 },
  { code: "day-60m", name: "Gói 1 ngày", minutes: 60, price: 79000, hours: 24 },
  { code: "week-420m", name: "Gói 1 tuần", minutes: 420, price: 499000, hours: 168 },
  { code: "month-1800m", name: "Gói 1 tháng", minutes: 1800, price: 1799000, hours: 720 },
];
export function PlanCredits() {
  const number = new Intl.NumberFormat("vi-VN");
  return (
    <div className="plan-credits">
      <p>1 credit = 1 phút livestream với Người dẫn AI.</p>
      <ul>
        {packs.map((pack) => (
          <li key={pack.code}>
            <strong>
              {pack.name} · {number.format(pack.minutes)} phút
            </strong>
            {" · "}
            {number.format(pack.price)}đ · Có hạn {pack.hours} giờ kể từ thanh toán thành công.
          </li>
        ))}
      </ul>
      <p>
        Dùng thử miễn phí: 10 phút, do quản trị cấp, mặc định có hạn 14 ngày kể từ lúc cấp. Không
        bán.
      </p>
      <p>
        Mỗi lần mua có hạn riêng. Dùng phút sắp hết hạn trước. Phút còn dư hết hạn cùng gói, không
        cộng dồn và không hoàn tiền.
      </p>
    </div>
  );
}
