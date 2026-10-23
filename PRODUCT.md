# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Người dùng chính là nhà bán lẻ, chủ cửa hàng, thương hiệu và doanh nghiệp tại Việt Nam muốn tổ chức livestream bán hàng nhưng không cần hiểu sâu về kỹ thuật phát sóng hay AI. Họ cần thiết lập nhanh, nhìn thấy trạng thái rõ ràng và được hướng dẫn từng bước từ kết nối kênh đến bắt đầu phiên live.

## Product Purpose

LIVENTO cung cấp một nền tảng KOL AI Livestream hợp nhất để doanh nghiệp tạo và quản lý người dẫn AI, nội dung, sản phẩm, tương tác khách hàng, kiểm duyệt, phân phối đa nền tảng, chi phí và hiệu quả bán hàng tại một nơi. Thành công nghĩa là người dùng có thể chuẩn bị, thử và vận hành một phiên livestream an toàn mà không cần đội ngũ kỹ thuật chuyên biệt.

## Positioning

LIVENTO kết hợp khu vực chuẩn bị theo từng bước với một Studio điều hành trực tiếp, nơi người dùng vừa xem KOL AI vừa quản lý kịch bản, sản phẩm, hội thoại, kiểm duyệt và điểm phát từ cùng một luồng công việc.

## Operating Context

- Người dùng làm việc chủ yếu trên trình duyệt máy tính tại cửa hàng hoặc văn phòng; điện thoại được dùng để theo dõi và xử lý nhanh.
- Luồng chính gồm: tạo không gian làm việc, chọn KOL AI, chuẩn bị nội dung và sản phẩm, kết nối nền tảng, kiểm tra trước khi phát, bắt đầu live, theo dõi tương tác và xem báo cáo.
- Các nền tảng nằm trong phạm vi sản phẩm gồm TikTok, TikTok Shop, Facebook, YouTube và các điểm phát được backend hỗ trợ.
- Hỗ trợ trực tiếp qua trợ lý chat, Hotline `0965 258 279` và email `support@livento.id.vn` là một phần của hành trình khách hàng.

## Capabilities and Constraints

- Frontend phải sử dụng các API hiện có; không làm lộ credential, secret, endpoint nội bộ hoặc dữ liệu kỹ thuật không cần thiết cho khách hàng.
- Studio phải giữ đầy đủ năng lực backend phù hợp với người vận hành nhưng gom chi tiết chuyên sâu vào khu vực nâng cao.
- Trạng thái loading, rỗng, lỗi, chưa kết nối và đang phát phải có chỉ dẫn rõ ràng bằng tiếng Việt.
- Các lựa chọn tải Windows, iOS và Android chỉ được công bố là khả dụng khi có URL phân phối thật; nếu chưa có phải hiển thị trung thực là đang chuẩn bị.
- Web app có thể cài như PWA trên trình duyệt hỗ trợ. PWA cung cấp giao diện ứng dụng và lớp vỏ ngoại tuyến; dữ liệu thời gian thực, API và thao tác thay đổi vẫn cần kết nối mạng và không được giả vờ đã đồng bộ.
- Không được dùng emoji trong giao diện.
- Chưa có bằng chứng được xác nhận về khách hàng, doanh số, tỷ lệ tăng trưởng hoặc benchmark; giao diện không được tự tạo các tuyên bố này.

## Brand Commitments

- Giữ tên LIVENTO, logo hiện có và định vị KOL AI Livestream cho doanh nghiệp.
- Ngôn ngữ chính là tiếng Việt, rõ ràng, gần gũi với người bán và hạn chế thuật ngữ kỹ thuật.
- Trải nghiệm phải chuyên nghiệp, uy tín, thân thiện, chuyển động mượt và không mang phong cách giao diện AI đại trà.
- Màu nhận diện hiện có dựa trên xanh đậm, trắng và cyan; các thay đổi phải giữ khả năng nhận diện của logo.

## Evidence on Hand

- Logo: `apps/studio/assets/livento-logo.png`.
- Hình ảnh KOL AI và sản phẩm: `apps/studio/assets/`.
- Giao diện marketing, Studio và API tích hợp hiện có trong `apps/studio/src/`.
- Ảnh Studio do người dùng cung cấp trong cuộc trao đổi là tài liệu tham khảo cho bố cục và luồng điều khiển, không phải tài sản để sao chép.
- Website `livestreamagent.online` được người dùng chỉ định làm tài liệu tham khảo về nhịp kể chuyện và cách minh họa tính năng; các số liệu và lời chứng thực trên website đó không phải bằng chứng của LIVENTO.

## Product Principles

1. Hướng dẫn trước, cấu hình sau: mỗi bước phải trả lời người dùng cần làm gì tiếp theo.
2. Một màn hình, một quyết định chính: ưu tiên hành động quan trọng và giảm tải nhận thức.
3. Xem được trước khi phát: KOL AI, âm thanh, nội dung và điểm phát phải có trạng thái kiểm tra rõ ràng.
4. Chi tiết kỹ thuật ở đúng chỗ: giữ năng lực nhưng không bắt người bán đọc thông tin dành cho kỹ sư.
5. Trung thực theo trạng thái thật: không dùng số liệu, nền tảng hoặc bản tải chưa sẵn sàng để tạo kỳ vọng sai.

## Accessibility & Inclusion

Giao diện phải sử dụng được bằng bàn phím, có focus rõ ràng, hỗ trợ `prefers-reduced-motion`, duy trì độ tương phản WCAG AA và thích ứng từ màn hình điện thoại đến desktop. Chuyển động không được làm nội dung cốt lõi biến mất khi JavaScript hoặc IntersectionObserver không hoạt động.
