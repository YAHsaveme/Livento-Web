import { routePaths } from "./routes.ts";

export const helpCategories = [
  "Tất cả",
  "Bắt đầu",
  "Kết nối và live",
  "Thanh toán",
  "Dữ liệu và hỗ trợ",
] as const;
export type HelpCategory = (typeof helpCategories)[number];
export interface HelpArticle {
  id: string;
  category: Exclude<HelpCategory, "Tất cả">;
  title: string;
  summary: string;
  steps: readonly string[];
  action: { label: string; href: string };
}

export const helpArticles: readonly HelpArticle[] = [
  {
    id: "xac-minh-email",
    category: "Bắt đầu",
    title: "Xác minh email để bắt đầu",
    summary:
      "Bạn cần xác minh email và đồng ý phiên bản điều khoản hiện hành trước khi dùng Studio.",
    steps: [
      "Đăng nhập, chọn nhận mã trên màn hình xác minh và kiểm tra cả thư rác.",
      "Nhập mã 6 chữ số trong vòng 10 phút. Nếu cần gửi lại, chờ ít nhất một phút; mã mới thay thế mã cũ.",
      "Đọc và đồng ý Điều khoản, Chính sách bảo mật nếu được yêu cầu, rồi tiếp tục vào Studio. Nếu đăng nhập bằng Google, bạn vẫn cần xác nhận điều khoản.",
    ],
    action: { label: "Đăng nhập để xác minh", href: routePaths.login },
  },
  {
    id: "quen-mat-khau",
    category: "Bắt đầu",
    title: "Quên mật khẩu hoặc không nhận được mã",
    summary: "Dùng đúng email tài khoản và kiểm tra hộp thư rác trước khi yêu cầu mã mới.",
    steps: [
      "Chọn Quên mật khẩu ở màn hình đăng nhập, nhập email rồi nhận mã 6 chữ số. Màn hình sẽ chuyển sang bước nhập mã, mật khẩu mới (12-128 ký tự, ít nhất ba nhóm: chữ thường, chữ hoa, số hoặc ký hiệu) và xác nhận mật khẩu.",
      "Mã đặt lại mật khẩu và mã xác minh email là hai loại riêng. Nhập mã đặt lại ở bước Đặt lại mật khẩu; nếu mã sai hoặc hết hạn, chọn Gửi lại mã (mã mới thay thế mã cũ). Sau khi đổi xong, đăng nhập lại bằng mật khẩu mới.",
      "Nếu vẫn chưa nhận được thư, liên hệ hỗ trợ; không gửi mật khẩu, mã xác nhận hay ảnh chứa mã cho bất kỳ ai.",
    ],
    action: { label: "Đặt lại mật khẩu", href: routePaths.forgotPassword },
  },
  {
    id: "workspace-va-quyen",
    category: "Bắt đầu",
    title: "Tạo không gian làm việc và mời đồng đội",
    summary: "Không gian làm việc là nơi nhóm cùng quản lý sản phẩm, Người dẫn AI và phiên live.",
    steps: [
      "Sau khi xác minh tài khoản, vào Studio và tạo doanh nghiệp. Studio tự chuẩn bị doanh nghiệp, sau đó bạn kết nối kênh bán và tạo phiên livestream. Chọn avatar và giọng nói riêng cho từng phiên.",
      "Nếu tài khoản chưa có không gian làm việc, Studio sẽ mở bước tạo không gian làm việc. Nếu có nhiều không gian làm việc, chọn ở ô Không gian làm việc đang sử dụng trên thanh đầu Studio (cần kết thúc phiên đang chạy trước khi chuyển), rồi mời thành viên hoặc đổi quyền trong Cài đặt. Nút Đăng xuất nằm cạnh ô này.",
      "Một số thao tác chỉ dành cho chủ sở hữu. Nếu không thấy quyền cần dùng, nhờ chủ không gian làm việc kiểm tra lời mời và vai trò của bạn.",
    ],
    action: { label: "Vào Studio", href: routePaths.studio },
  },
  {
    id: "ket-noi-facebook",
    category: "Kết nối và live",
    title: "Kết nối hoặc khôi phục kết nối Facebook",
    summary: "Kiểm tra đúng Page và trạng thái kết nối trước khi chuẩn bị phiên live.",
    steps: [
      "Mở phần kết nối nền tảng trong Studio, chọn kết nối Facebook và hoàn tất cấp quyền trong cửa sổ Facebook.",
      "Đảm bảo tài khoản Facebook có quyền quản lý Page bạn định phát. Kiểm tra lại Page đã chọn sau khi quay về Studio.",
      "Nếu kết nối mất quyền hoặc hết hạn, kết nối lại trước khi bắt đầu phiên mới. Nếu đang live, xem trạng thái phiên và liên hệ hỗ trợ trước khi thử thao tác có thể ngắt phát.",
    ],
    action: { label: "Kiểm tra kết nối trong Studio", href: routePaths.studio },
  },
  {
    id: "san-pham-va-kich-ban",
    category: "Kết nối và live",
    title: "Chuẩn bị sản phẩm và kịch bản",
    summary:
      "Thông tin sản phẩm đầy đủ giúp Người dẫn AI trình bày và trả lời đúng nội dung bạn cung cấp.",
    steps: [
      "Trong Sản phẩm, kiểm tra tên, giá, biến thể và nội dung được phép giới thiệu.",
      "Tạo hoặc chọn phiên, gắn các sản phẩm cần dùng và rà soát kịch bản trước khi phát.",
      "Nếu màn hình yêu cầu sửa dữ liệu hoặc duyệt nội dung, hoàn tất yêu cầu đó rồi kiểm tra lại trạng thái sẵn sàng.",
    ],
    action: { label: "Chuẩn bị trong Studio", href: routePaths.studio },
  },
  {
    id: "truoc-khi-phat",
    category: "Kết nối và live",
    title: "Kiểm tra trước khi bắt đầu live",
    summary: "Chỉ bắt đầu khi phiên, nền tảng và số dư đều sẵn sàng trên màn hình.",
    steps: [
      "Kiểm tra đúng không gian làm việc, phiên, Page, Người dẫn AI, sản phẩm và kịch bản.",
      "Xem số dư phút, lượt ảnh, lượt video và tình trạng giọng/avatar đang được cung cấp. Nếu một lựa chọn không khả dụng, kiểm tra thông báo trên màn hình.",
      "Nhấn bắt đầu một lần và theo dõi trạng thái. Khi đang chuẩn bị hoặc đang phát, không tạo phiên khác để thay thế chỉ vì thao tác chưa phản hồi ngay.",
    ],
    action: { label: "Mở bảng điều phối", href: routePaths.studio },
  },
  {
    id: "live-gap-su-co",
    category: "Kết nối và live",
    title: "Làm gì khi live gặp sự cố?",
    summary: "Giữ lại trạng thái và mã phiên để đội hỗ trợ có thể kiểm tra đúng buổi phát.",
    steps: [
      "Đọc thông báo trên bảng điều phối và kiểm tra kết nối mạng, nền tảng cùng số dư.",
      "Chỉ dùng thao tác tạm dừng, tiếp tục hoặc kết thúc mà màn hình đang cho phép. Đợi xác nhận trạng thái trước khi thử lại.",
      "Nếu cần hỗ trợ, gửi mã phiên, thời điểm xảy ra lỗi và ảnh thông báo đã che thông tin riêng tư. Không gửi mật khẩu, token hoặc mã stream.",
    ],
    action: { label: "Liên hệ hỗ trợ", href: routePaths.contact },
  },
  {
    id: "so-du-live",
    category: "Thanh toán",
    title: "Xem số dư phút live, lượt ảnh và lượt video",
    summary:
      "Số dư gồm phút live, lượt ảnh và lượt video, tính riêng; hãy kiểm tra trước mỗi phiên.",
    steps: [
      "Xem số dư trong Studio và kiểm tra gói muốn mua trên trang thanh toán.",
      "Số đã dùng và tiền thanh toán là hai thông tin khác nhau. Một điều chỉnh số dư không đồng nghĩa với hoàn tiền mặt.",
      "Nếu thấy số liệu cần kiểm tra, cung cấp mã đơn hoặc mã phiên cho hỗ trợ; không tự suy ra mức phí từ thông báo chưa có đủ dữ liệu.",
    ],
    action: { label: "Xem bảng giá", href: routePaths.checkout },
  },
  {
    id: "thanh-toan-dang-cho",
    category: "Thanh toán",
    title: "Đã chuyển tiền nhưng đơn vẫn đang chờ",
    summary: "Kiểm tra trạng thái đơn hiện tại trước khi tạo hoặc thanh toán thêm đơn khác.",
    steps: [
      "Mở lại trang kết quả thanh toán hoặc Lịch sử thanh toán trong Cài đặt không gian làm việc.",
      "Đối chiếu mã đơn, số tiền và trạng thái giao dịch. Không chuyển tiền lần nữa chỉ vì số dư chưa cập nhật ngay.",
      "Nếu trạng thái chưa cập nhật, liên hệ hỗ trợ kèm mã đơn và thời điểm giao dịch; che thông tin ngân hàng không cần thiết trong ảnh gửi kèm.",
    ],
    action: { label: "Kiểm tra lịch sử trong Studio", href: routePaths.studio },
  },
  {
    id: "bien-nhan-va-csv",
    category: "Thanh toán",
    title: "Tải biên nhận và CSV thanh toán",
    summary: "Các đơn đã thanh toán có biên nhận để bạn tải về và đối chiếu.",
    steps: [
      "Chọn không gian làm việc ở ô Không gian làm việc đang sử dụng trên thanh đầu Studio, rồi vào Cài đặt và mở Lịch sử thanh toán.",
      "Chọn tải biên nhận ở đơn đã thanh toán, hoặc xuất CSV để xem danh sách đơn.",
      "Biên nhận Livento không phải hóa đơn VAT. Với yêu cầu hoàn tiền hoặc điều chỉnh, liên hệ hỗ trợ để được kiểm tra trường hợp cụ thể.",
    ],
    action: { label: "Mở lịch sử thanh toán", href: routePaths.studio },
  },
  {
    id: "xuat-du-lieu",
    category: "Dữ liệu và hỗ trợ",
    title: "Xuất dữ liệu tài khoản và không gian làm việc",
    summary:
      "Bạn có thể tải hồ sơ của mình; chủ không gian làm việc có thêm chức năng xuất dữ liệu doanh nghiệp.",
    steps: [
      "Vào Cài đặt trong Studio và chọn xuất hồ sơ tài khoản hoặc dữ liệu không gian làm việc nếu bạn là chủ sở hữu.",
      "Bản xuất không gian làm việc gồm sản phẩm, biến thể, nội dung giới thiệu, kịch bản đã lưu và thông tin tóm tắt phiên. File media và một số nội dung chỉ tạo khi chạy live không nằm trong bản xuất này.",
      "Dữ liệu có thể thay đổi trong lúc tải. Với bản xuất lớn hoặc yêu cầu đầy đủ hơn, liên hệ hỗ trợ; cất file đã tải ở nơi an toàn.",
    ],
    action: { label: "Mở Cài đặt trong Studio", href: routePaths.studio },
  },
  {
    id: "yeu-cau-xoa-du-lieu",
    category: "Dữ liệu và hỗ trợ",
    title: "Yêu cầu xóa tài khoản hoặc dữ liệu",
    summary: "Hiện yêu cầu xóa cần được đội hỗ trợ tiếp nhận và xác minh.",
    steps: [
      "Gửi yêu cầu từ kênh hỗ trợ, nêu tài khoản và phạm vi dữ liệu bạn muốn xử lý.",
      "Đội hỗ trợ sẽ kiểm tra danh tính, quyền sở hữu và dữ liệu liên quan trước khi xử lý. Không gửi mật khẩu hay mã xác nhận để chứng minh danh tính.",
      "Xuất dữ liệu không đồng nghĩa với xóa dữ liệu. Việc rời không gian làm việc cũng không tự xóa tài khoản hoặc dữ liệu của cả nhóm.",
    ],
    action: { label: "Gửi yêu cầu hỗ trợ", href: routePaths.contact },
  },
];

export function normalizeHelpSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLocaleLowerCase("vi-VN");
}
export function findHelpArticles(
  query: string,
  category: HelpCategory = "Tất cả",
): readonly HelpArticle[] {
  const words = normalizeHelpSearch(query.slice(0, 200)).trim().split(/\s+/).filter(Boolean);
  return helpArticles.filter((article) => {
    if (category !== "Tất cả" && article.category !== category) return false;
    const text = normalizeHelpSearch([article.title, article.summary, ...article.steps].join(" "));
    return words.every((word) => text.includes(word));
  });
}
