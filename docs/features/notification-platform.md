# Thông báo Livento: trải nghiệm và hợp đồng dự kiến

Ngày kiểm tra: **21/09/2026**. Đây là kế hoạch, chưa phải tính năng đã triển khai. Backend, dữ liệu, capacity và backlog chuẩn ở [Livento-API](../../../Livento-API/docs/architecture/notification-platform-plan.vi.md); Facebook vẫn là [ưu tiên tích hợp](facebook-integration.md).

## Luồng người bán

Studio có inbox bền vững cho đúng workspace và người nhận: Page cần kết nối lại, phiên phát lỗi, AI bị khóa ngân sách, lời mời hoặc công việc hoàn tất. Toast báo phản hồi ngắn của thao tác hiện tại; toast không thay inbox. Cảnh báo live đang hoạt động đặt gần phiên tương ứng, gom lỗi trùng để tránh che điều khiển dừng phiên.

Danh sách hiển thị nội dung tiếng Việt tối thiểu, thời điểm theo timezone và hành động “Xem phiên”, “Kết nối lại” hoặc “Xem ngân sách” theo capability. Không hiện JWT, token Page, stream key, raw provider error hay email của người khác. Mở item kiểm tra lại workspace và quyền tài nguyên; link không tự chuyển tài khoản hoặc thực hiện mutation.

Badge chỉ đếm item chưa đọc của user trong workspace hiện tại. Đánh dấu đã đọc là thao tác riêng; mở màn hình không tự xác nhận rằng tin email/SMS đã đến. Optimistic update phải rollback khi lỗi và hợp nhất server state; không cộng badge trực tiếp từ mỗi SSE có thể lặp.

## Hợp đồng đề xuất, chưa có endpoint tương ứng

| Thao tác                    | Hình dạng dự kiến                                                                        | Bất biến                                                                                                       |
| --------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Tải inbox                   | `GET /notifications?cursor=&limit=` → items, next_cursor, unread_count                   | Backend derive actor/tenant; cursor opaque, limit bounded, thứ tự created_at+id ổn định                        |
| Đọc item                    | `PUT /notifications/{id}/read` → read_at, unread_count                                   | Idempotent, chỉ recipient có quyền; không đo “read” của provider                                               |
| Đọc preference              | `GET /notification-preferences` → version, channel capabilities, policy                  | Trạng thái kênh từ backend; marketing không tự opt-in                                                          |
| Lưu preference              | `PUT /notification-preferences` + version/If-Match                                       | Conflict rõ ràng khi tab khác sửa; báo đã lưu sau ACK, không làm mất opt-out                                   |
| Đăng ký push, giai đoạn sau | `POST /notification-endpoints` với provider, identifier_kind, identifier, device binding | Chỉ sau user gesture và browser permission; schema theo SDK/FID/token thực đã chọn; không gửi secrets provider |
| Thu hồi endpoint            | `DELETE /notification-endpoints/{id}`                                                    | Kiểm tra ownership; logout/shared device ngừng binding hiện tại, không xóa thiết bị người khác                 |
| Realtime                    | `notification.changed` chứa event_id, notification_id, version                           | Hint để invalidate/refetch; không chứa toàn bộ PII hay token; fallback polling có backoff                      |

Đây là tên tương đối đề xuất; khi triển khai phải dùng prefix/gateway convention thực và sinh DTO từ OpenAPI chuẩn vào `packages/contracts`, không copy một bộ types độc lập trong component. Browser không gọi notification intake nội bộ hoặc tự chọn priority/địa chỉ nhận/HTML.

Item dự kiến gồm id, type, title, plain_text, created_at, read_at, expires_at, action đã allowlist, data_origin và delivery_summary nếu user cần. `data_origin=simulation` luôn có nhãn “Dữ liệu mô phỏng”, không đưa vào số liệu thực. `provider_accepted`, `delivered`, `read` có nghĩa khác nhau; chỉ hiển thị trạng thái có bằng chứng.

## Preference và trạng thái giao diện

Người dùng chọn kênh cho từng nhóm, giờ yên tĩnh và múi giờ. Nêu rõ loại cảnh báo hệ thống có policy riêng; không vẽ công tắc cho lựa chọn backend không hỗ trợ. Marketing tắt khi chưa có consent. Push `not_supported`, `permission_denied`, `not_configured` cần lời giải thích và hành động phù hợp, không lặp browser permission prompt lúc tải trang.

| Trạng thái                     | Hành vi                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------- |
| Loading lần đầu                | Skeleton ngắn, không báo 0 notification khi chưa tải                         |
| Empty                          | “Bạn chưa có thông báo trong workspace này”                                  |
| Offline/degraded               | Giữ dữ liệu đã tải có nhãn, không báo thao tác đã lưu; retry có backoff      |
| Lỗi quyền/revoked membership   | Xóa cache scope cũ, dừng SSE của workspace; không tiếp tục hiển thị PII      |
| Item hết hạn/tài nguyên bị xóa | Giải thích, disable action; không tự fallback sang workspace khác            |
| Preference conflict            | Giữ bản chỉnh của user, tải version mới và cho so sánh; không ghi đè im lặng |
| Notification trùng/reorder     | Merge theo ID+version; unread count lấy server                               |

Feature đặt theo domain trong Studio và API adapter hiện có, component dùng design tokens/SCSS của Livento. Kiểm tra keyboard, focus khi đóng panel, screen reader, aria-live vừa đủ và reduced-motion. PC/tablet/mobile không tràn; text dài tiếng Việt và zoom 200% vẫn thao tác được. Không dùng emoji.

## Backlog dùng chung

Tất cả đang **open**; chi tiết acceptance và dependencies trong kế hoạch API.

| ID    | Phần việc Web và kiểm chứng                                                                               |
| ----- | --------------------------------------------------------------------------------------------------------- |
| NT-00 | Chốt ngôn ngữ UI/type/status/DTO với Backend, giữ workspace và recipient tách biệt                        |
| NT-01 | Phân biệt accepted/delivery failed, cập nhật UX lời mời theo async contract; không hứa đã gửi từ HTTP 202 |
| NT-02 | Inbox cursor/read/unread, SSE refetch, reload/offline, duplicate và hai tab                               |
| NT-03 | Preference opt-out/quiet hours/timezone/version conflict, không fallback về opt-in                        |
| NT-04 | Nội dung email/inbox nhất quán template version; retry không thay nội dung                                |
| NT-05 | UI support chỉ hiện failure/retry cần thiết; redrive không dành cho user thường                           |
| NT-06 | Link Facebook/AI về đúng Page/phiên/workspace, reconnect và budget states                                 |
| NT-07 | Browser push permission, endpoint ownership, shared-device logout, SDK contract                           |
| NT-08 | Campaign/SMS sau giai đoạn đầu; không tự gửi sang kênh khác vì chưa đọc                                   |
| NT-09 | IDOR, escaped content, deeplink allowlist, cache tenant isolation và PII redaction                        |
| NT-10 | Test browser PC/tablet/mobile, reconnect storm và UI khi queue chậm bằng fixture                          |
| NT-11 | Feature gate/canary/rollback theo bằng chứng được phép, không deploy trong rà soát                        |

Capacity 500.000/phút là mục tiêu đỉnh giả định; chưa có benchmark của Livento. Rà soát hiện tại không thêm UI hoặc SDK/provider. Nghiệm thu cần contract tests, backend integration với DB/Kafka, browser evidence và canary riêng.
