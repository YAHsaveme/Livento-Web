# Vận hành AI — phạm vi thiết kế

Màn hình `/van-hanh-ai` phục vụ người vận hành nền tảng đã được chỉ định. Đây là phần mở rộng của Livento hiện có: giữ nền navy, chữ sáng, điểm nhấn cyan, font và biến màu của Studio. Không đổi nhận diện hoặc thiết kế lại các trang bán hàng. Mục tiêu là tìm một nhóm chức năng, chọn thao tác, nhập thông tin cần thiết và xem kết quả thật trả qua backend Livento.

Thiết kế bắt đầu ở mobile: một cột, điều hướng nhóm cuộn ngang, biểu mẫu có nhãn, vùng bấm tối thiểu 44px. Từ 800px, nhóm chức năng chuyển thành cột trái. Mỗi lần chỉ hiển thị một thao tác. Chọn thao tác đọc mặc định; xóa cần xác nhận lần hai. Chế độ JSON nâng cao mở theo nhu cầu để hỗ trợ toàn bộ cấu trúc hợp đồng AI. Không có credential AI trong browser.

Trạng thái cần kiểm tra: tải, hết phiên/thiếu quyền, thành công JSON, lỗi, âm thanh, tiến độ, dừng chờ, xác nhận xóa. Không dùng emoji, không hiển thị dữ liệu giả như kết quả AI thật. Fixture browser chạy loopback và luôn ghi rõ dữ liệu kiểm thử trong phản hồi. Ảnh kiểm thử ghi nhận DOM thật; phần đệm đen ngoài vùng trang là hành vi capture của browser nhúng, không phải CSS sản phẩm. Chưa có comp mới; định hướng kế thừa thiết kế hiện hữu.
