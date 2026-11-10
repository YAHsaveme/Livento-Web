import { SiteFrame } from "../components/SiteFrame";
import { useDocumentTitle } from "../useDocumentTitle";

type LegalPageProps = { type: "privacy" | "terms" };

const content = {
  privacy: {
    eyebrow: "Bảo mật và quyền riêng tư",
    title: "LIVENTO bảo vệ dữ liệu của bạn như thế nào",
    updated: "Có hiệu lực từ ngày 23/07/2026. Cập nhật lần cuối ngày 01/11/2026.",
    sections: [
      [
        "Dữ liệu chúng tôi xử lý",
        "LIVENTO xử lý thông tin tài khoản, không gian làm việc, cấu hình Người dẫn AI, dữ liệu sản phẩm, sự kiện livestream, usage và audit log cần thiết để cung cấp dịch vụ. Chúng tôi không yêu cầu đưa mật khẩu hoặc stream key nền tảng xuống trình duyệt.",
      ],
      [
        "Mục đích sử dụng",
        "Dữ liệu được dùng để vận hành phiên live, thực thi kiểm duyệt, tính usage, cung cấp analytics, hỗ trợ khách hàng, phát hiện sự cố và bảo vệ hệ thống.",
      ],
      [
        "Đo lường website có chấp thuận",
        "Khi bạn đồng ý, LIVENTO ghi nhận lượt xem trang và lượt bấm liên kết trên website. Mỗi sự kiện gồm: mã sự kiện ngẫu nhiên, loại sự kiện (xem trang hoặc bấm liên kết), đường dẫn trang không kèm chuỗi truy vấn và nội dung sau dấu #, mã của liên kết hoặc nút được bấm (đường dẫn nội bộ, tên miền bên ngoài hoặc loại liên hệ, không gồm số điện thoại hay email), tên miền của trang dẫn bạn tới (nguồn truy cập), loại thiết bị, mã phiên ngẫu nhiên của trình duyệt (không băm), thời điểm xảy ra và thời điểm hệ thống nhận. Mã nhận diện trình duyệt được tạo ngẫu nhiên, lưu bằng cookie HttpOnly hết hạn sau 90 ngày kể từ khi được tạo và được băm bằng HMAC-SHA256 trước khi lưu. Hệ thống không ghi nhận vị trí, không đọc hoặc lưu nội dung biểu mẫu, không fingerprint thiết bị và không lưu địa chỉ IP vào dữ liệu đo lường. Giống mọi máy chủ web, nhật ký vận hành và cơ chế giới hạn tần suất truy cập có xử lý tạm thời địa chỉ IP; khóa giới hạn tần suất được băm.",
      ],
      [
        "Đo lường sử dụng Studio có chấp thuận",
        "Chỉ khi bạn đã đăng nhập và chọn Cho phép trong Studio, LIVENTO mới ghi nhận cách bạn dùng Studio. Mỗi sự kiện gồm: mã sự kiện ngẫu nhiên, loại sự kiện (bắt đầu phiên, đang hoạt động, xem màn hình, dùng tính năng), màn hình hoặc khu vực chức năng, tính năng đã dùng (tạo dự án, chuẩn bị phiên live), loại thiết bị (điện thoại, máy tính bảng hoặc máy tính), mã không gian làm việc, thời điểm xảy ra và thời điểm hệ thống nhận. Mã người dùng và mã phiên trong sự kiện được băm bằng HMAC-SHA256 trước khi lưu. Hệ thống không ghi nhận vị trí, không thu nội dung dự án, kịch bản, sản phẩm, bình luận hay nội dung biểu mẫu và không lưu địa chỉ IP vào dữ liệu đo lường. Giống mọi máy chủ web, nhật ký vận hành và cơ chế giới hạn tần suất truy cập có xử lý tạm thời địa chỉ IP; khóa giới hạn tần suất được băm. Riêng bản ghi chấp thuận lưu mã tài khoản (không băm) cùng trạng thái cho phép hoặc không cho phép, phiên bản chính sách và thời điểm cập nhật, để Studio biết có được đo hay không. Dữ liệu sự kiện được giữ 90 ngày kể từ khi ghi nhận, sau đó hệ thống tự động xóa; việc xóa chạy định kỳ nên có thể diễn ra muộn hơn mốc này một thời gian ngắn. Bản ghi chấp thuận được giữ trong thời gian tài khoản còn tồn tại và được cập nhật mỗi khi bạn đổi lựa chọn. Bạn có thể rút lại chấp thuận bất kỳ lúc nào trong mục Quyền riêng tư của Studio. Khi trình duyệt bật Global Privacy Control hoặc Do Not Track, Studio không gửi sự kiện đo lường.",
      ],
      [
        "Quyền từ chối đo lường",
        "Bạn có thể chọn Từ chối ngay trên thông báo quyền riêng tư. LIVENTO cũng tự động tôn trọng Global Privacy Control và Do Not Track; khi đó sự kiện đo lường không được gửi. Việc từ chối không ảnh hưởng đến khả năng xem website hoặc sử dụng Studio.",
      ],
      [
        "Dữ liệu TikTok",
        "Khi người dùng chủ động kết nối TikTok, LIVENTO chỉ yêu cầu các quyền đã hiển thị trên màn hình chấp thuận. Với user.info.basic, chúng tôi xử lý open_id, tên hiển thị và ảnh đại diện để xác định đúng tài khoản được gắn vào không gian làm việc. Access token và refresh token chỉ được xử lý ở backend, không được chuyển cho AI Runtime.",
      ],
      [
        "Cơ sở và quyền kiểm soát",
        "Dữ liệu TikTok chỉ được xử lý sau khi người dùng chấp thuận. Người dùng có thể ngắt kết nối trong LIVENTO, thu hồi quyền trong TikTok hoặc yêu cầu xóa dữ liệu liên kết qua trang Liên hệ. Việc thu hồi không ảnh hưởng đến dữ liệu phải lưu theo nghĩa vụ pháp lý hợp lệ.",
      ],
      [
        "Tenant và quyền truy cập",
        "Mỗi không gian làm việc được cô lập theo tenant. Truy cập API yêu cầu xác thực và được kiểm tra theo vai trò, quyền và không gian làm việc trong token.",
      ],
      [
        "AI và dữ liệu sản phẩm",
        "Frontend không gọi trực tiếp AI Runtime. Backend chỉ chuyển ngữ cảnh đã được cho phép, loại bỏ thông tin nhạy cảm và giữ token nền tảng ngoài phạm vi của AI.",
      ],
      [
        "Lưu trữ và xóa dữ liệu",
        "Thông tin kết nối được lưu trong thời gian tài khoản còn hoạt động hoặc khi cần cung cấp dịch vụ, bảo mật và tuân thủ nghĩa vụ pháp lý. Khi kết nối bị thu hồi, LIVENTO vô hiệu hóa token và xóa hoặc ẩn danh dữ liệu không còn cần thiết theo quy trình lưu trữ áp dụng.",
      ],
      [
        "Nhà cung cấp và chuyển dữ liệu",
        "LIVENTO có thể sử dụng nhà cung cấp hạ tầng, lưu trữ, phân tích, thanh toán và AI để cung cấp dịch vụ. Các nhà cung cấp chỉ được nhận phạm vi dữ liệu cần thiết theo hợp đồng và biện pháp bảo vệ phù hợp. Dữ liệu nền tảng không được bán cho bên thứ ba.",
      ],
      [
        "Liên hệ",
        "Yêu cầu truy cập, điều chỉnh, xuất, thu hồi hoặc xóa dữ liệu được tiếp nhận qua trang Liên hệ của LIVENTO. Vui lòng cung cấp email tài khoản và không gian làm việc liên quan để chúng tôi xác minh quyền yêu cầu.",
      ],
    ],
  },
  terms: {
    eyebrow: "Điều khoản dịch vụ",
    title: "Nguyên tắc sử dụng nền tảng LIVENTO",
    updated: "Có hiệu lực từ ngày 23/07/2026. Cập nhật lần cuối ngày 23/07/2026.",
    sections: [
      [
        "Tài khoản và không gian làm việc",
        "Người dùng chịu trách nhiệm cung cấp thông tin chính xác, bảo vệ thông tin đăng nhập và chỉ mời thành viên có thẩm quyền vào không gian làm việc doanh nghiệp.",
      ],
      [
        "Nội dung và dữ liệu sản phẩm",
        "Khách hàng chịu trách nhiệm về quyền sử dụng nội dung, hình ảnh, giọng nói, nhãn hiệu và dữ liệu sản phẩm đưa vào hệ thống. Nội dung không được vi phạm pháp luật hoặc chính sách nền tảng phát.",
      ],
      [
        "Người dẫn AI và kiểm duyệt",
        "Người dẫn AI là công cụ hỗ trợ vận hành. Khách hàng phải thiết lập policy phù hợp và duy trì quyền can thiệp của con người đối với claim nhạy cảm, ngành hàng hạn chế và tình huống rủi ro.",
      ],
      [
        "Kết nối nền tảng thứ ba",
        "TikTok, YouTube, Facebook, Shopee và các nền tảng khác có điều khoản riêng. Người dùng chỉ được kết nối tài khoản mà mình có thẩm quyền quản lý và phải tuân thủ quyền API đã cấp. Có thể ngắt kết nối hoặc thu hồi quyền bất kỳ lúc nào; một số tính năng sẽ dừng hoạt động sau khi quyền bị thu hồi.",
      ],
      [
        "Nội dung AI trên nền tảng thứ ba",
        "Khách hàng chịu trách nhiệm khai báo nội dung do AI tạo, nội dung thương mại, bản quyền âm thanh và các nhãn bắt buộc theo chính sách của nền tảng nhận. LIVENTO không bảo đảm nền tảng thứ ba sẽ phê duyệt, phân phối hoặc duy trì một nội dung hay phiên live.",
      ],
      [
        "Usage và ngân sách",
        "Chi phí được ghi nhận theo usage thực tế và gói dịch vụ. Budget Policy hỗ trợ cảnh báo, hạ cấp hoặc khóa nhưng không thay thế trách nhiệm cấu hình hạn mức của chủ không gian làm việc.",
      ],
      [
        "Giới hạn trách nhiệm",
        "LIVENTO cung cấp dịch vụ theo phạm vi hợp đồng và SLA đã được hai bên xác nhận. Các sự cố từ nền tảng thứ ba, đường truyền, tài khoản bị hạn chế hoặc nội dung do khách hàng cung cấp được xử lý theo điều khoản áp dụng.",
      ],
      [
        "Hiệu lực thương mại",
        "Giá, chu kỳ thanh toán, hoàn tiền, hủy gói và SLA chỉ có hiệu lực khi được LIVENTO phê duyệt và cung cấp trong hợp đồng hoặc chính sách thương mại chính thức.",
      ],
    ],
  },
};

export function LegalPage({ type }: LegalPageProps) {
  const page = content[type];
  useDocumentTitle(`${page.eyebrow} - LIVENTO`);
  return (
    <SiteFrame>
      <section className="legal-page">
        <div className="site-container legal-layout">
          <aside>
            <span className="site-eyebrow">{page.eyebrow}</span>
            <h1>{page.title}</h1>
            <p>{page.updated}</p>
            <a href="/lien-he">Liên hệ LIVENTO</a>
          </aside>
          <div className="legal-content">
            {page.sections.map(([title, text], index) => (
              <section key={title}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h2>{title}</h2>
                  <p>{text}</p>
                </div>
              </section>
            ))}
          </div>
        </div>
      </section>
    </SiteFrame>
  );
}
