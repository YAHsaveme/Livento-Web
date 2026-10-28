/** Public reference only. Never use these values to change frozen checkout grants or entitlements. */
export const publicMinutePacks = [
  {
    code: "day-30m",
    name: "Một phiên ngắn",
    minutes: 30,
    priceVnd: 49000,
    validityHours: 24,
    validityLabel: "24 giờ",
  },
  {
    code: "day-60m",
    name: "Một buổi bán hàng",
    minutes: 60,
    priceVnd: 79000,
    validityHours: 24,
    validityLabel: "24 giờ",
  },
  {
    code: "week-420m",
    name: "Kế hoạch một tuần",
    minutes: 420,
    priceVnd: 499000,
    validityHours: 168,
    validityLabel: "7 ngày",
  },
  {
    code: "month-1800m",
    name: "Kế hoạch một tháng",
    minutes: 1800,
    priceVnd: 1799000,
    validityHours: 720,
    validityLabel: "30 ngày",
  },
] as const;

/** Descriptive schema from the visible homepage, without invented reviews or rating claims. */
export const publicHomepageSchema = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "LIVENTO – Người dẫn AI livestream bán hàng trên Facebook",
  description:
    "Chuẩn bị sản phẩm, chọn một Người dẫn AI và kiểm tra phiên Facebook Live trước khi phát.",
  provider: { "@type": "Organization", name: "LIVENTO" },
  offers: publicMinutePacks.map((pack) => ({
    "@type": "Offer",
    name: `${pack.name}: ${pack.minutes} phút`,
    description: `Có hạn ${pack.validityLabel} từ lúc thanh toán thành công. Phút còn dư hết hạn cùng gói, không cộng dồn và không hoàn tiền.`,
    price: pack.priceVnd,
    priceCurrency: "VND",
  })),
};

export const publicFAQs = [
  {
    question: "LIVENTO hỗ trợ livestream ở đâu?",
    answer:
      "LIVENTO tập trung vào Facebook Live. Bạn cần kết nối Facebook và kiểm tra quyền truy cập, điểm phát trước khi bắt đầu. Các nền tảng khác chưa được công bố là khả dụng.",
  },
  {
    question: "Một phiên có bao nhiêu Người dẫn AI?",
    answer:
      "Mỗi phiên sử dụng một Người dẫn AI. Bạn chọn trong thư viện, nghe thử giọng nói và kiểm tra nội dung trước khi phát.",
  },
  {
    question: "Credit được tính như thế nào?",
    answer:
      "1 credit = 1 phút livestream AI được tính phí. Chọn gói theo số phút và hạn dùng phù hợp với lịch bán hàng; kiểm tra quyền lợi hiển thị trước khi thanh toán.",
  },
  {
    question: "Phút còn dư có được giữ lại không?",
    answer:
      "Mỗi lần mua có hạn riêng từ lúc thanh toán thành công. Phút còn dư hết hạn cùng gói, không cộng dồn và không hoàn tiền. Nếu dữ liệu cũ thiếu hạn dùng, hạn sử dụng là chưa xác định; hãy kiểm tra với hỗ trợ.",
  },
  {
    question: "Có gói dùng thử miễn phí không?",
    answer:
      "Dùng thử gồm đúng 10 phút, do quản trị cấp, mặc định có hạn 14 ngày từ lúc cấp. Không có gói Free để tự thanh toán. Các đăng ký và quyền lợi hiện có được giữ nguyên.",
  },
  {
    question: "Tôi cần chuẩn bị gì trước phiên đầu tiên?",
    answer:
      "Chuẩn bị thông tin sản phẩm, chọn Người dẫn AI và giọng nói, kiểm tra kịch bản rồi kết nối Facebook. Trong Studio, xem trước và kiểm tra trạng thái trước khi bắt đầu phiên.",
  },
] as const;
