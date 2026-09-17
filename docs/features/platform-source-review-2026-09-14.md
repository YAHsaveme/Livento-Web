# Tiêu chí UI từ rà soát nguồn ngày 14/09/2026

Đây là backlog UI, chưa phải chức năng đã triển khai. Hồ sơ nguồn và trạng thái backend nằm trong Livento-API/docs/architecture/source-review-2026-09-14.vi.md.

Khi mở rộng YouTube sau TikTok, hiển thị khoảng thời gian dữ liệu thực nhận và lần đọc cuối; analytics có độ trễ xử lý. Phân biệt public views, engaged metrics và doanh thu. Không coi thiếu quyền monetary là doanh thu bằng 0. Dùng thumbnail có sẵn và fallback. Không cam kết theo dõi xóa live chat dựa trên event chưa được API trả. Nguồn: [Analytics changelog](https://developers.google.com/youtube/analytics/revision_history), [Data API changelog](https://developers.google.com/youtube/v3/revision_history).

Skill `mirofish` trong Codex là hướng dẫn nghiên cứu/tích hợp, chưa tạo tính năng MiroFish trong Studio. Nếu bổ sung mô phỏng, cần luồng tạo job theo tenant, trạng thái tiến độ/hủy/lỗi, nguồn dữ liệu và giả định rõ ràng. Kết quả phải ghi là mô phỏng, không đưa vào biểu đồ khách hàng thực tế. Giữ luồng thiết lập livestream hiện tại; không yêu cầu người bán cấu hình LLM hoặc graph database trên giao diện công việc.

TikTok Shop vẫn cần grant dùng chung theo seller và xử lý lifecycle webhook trước khi có thể trình bày đồng bộ webhook là đang hoạt động. Quyền nền tảng và production canary vẫn là điều kiện cần xác minh.

API đã thêm lớp gọi Event API GET/PUT/DELETE, chưa công bố route workspace cho các thao tác này. Chưa thêm nút Studio gọi route chưa tồn tại. Khi nối tính năng, UI cần nhận trạng thái đối soát từ backend và phân biệt chưa cấp quyền, chờ cấu hình, đang đồng bộ và thất bại; thao tác xóa chỉ áp dụng topic được chọn.
