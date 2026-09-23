# Facebook trong Livento Studio

Cập nhật implementation **22/09/2026**. Đây là hợp đồng trải nghiệm và backlog, chưa phải xác nhận Facebook LIVE production. Facebook là ưu tiên hiện tại, thay thứ tự TikTok trong các tài liệu trước. Kế hoạch backend chuẩn: `Livento-API/docs/architecture/facebook-platform-integration-plan.vi.md`; nguồn nền tảng: `Livento-API/docs/architecture/source-review-2026-09-21.vi.md`.

## Hiện trạng

Studio có client OAuth/readiness/connections, callback dùng state một lần, PlatformPanel và actions destination/egress. Backend đã có Facebook Page OAuth và polling comments. Facebook create/end LiveVideo adapter chưa được bật: `live_control_available=false`. Webhook receipt chưa tương đương bình luận đã chuyển đến KOL AI. Không lấy mockData hoặc OAuth success làm bằng chứng sẵn sàng.

`PlatformPanel` đã có nút **Kết nối lại Facebook**, Page ID và trạng thái từ evidence `/me/permissions` thực: chưa xác minh, thiếu quyền, cần reconnect hoặc ghi nhận quyền khi kết nối. API phân trang Page, lưu tasks và timestamp; OpenAPI/shared contract dùng cùng schema. Evidence này chưa chứng minh quyền trên từng Page hoặc điều kiện LIVE. Readiness đầy đủ theo capability, subscription health và live controls vẫn đang triển khai.

[Permissions Reference](https://developers.facebook.com/documentation/development/permissions) đã xác nhận `pages_read_engagement` khác `pages_read_user_content` dành cho UGC gồm comments. FB-01/02 phải thể hiện thiếu quyền đọc bình luận riêng, không dùng kết nối Page thành công để suy ra có mọi quyền. Advanced Access cần Business Verification; quyền không dùng 90 ngày cần được cấp lại theo tài liệu. App Dashboard/grant thật vẫn chưa được xác minh.

## Luồng người bán

1. Chọn KOL AI và chuẩn bị nội dung/sản phẩm đã được duyệt.
2. Chọn Facebook, bắt đầu đăng nhập từ thao tác chủ động của owner/admin; callback làm sạch code/state khỏi URL theo cơ chế hiện hữu.
3. Chọn Page từ danh sách backend trả đầy đủ phân trang. Hiện tên/ảnh/định danh dễ phân biệt; không gọi Page là tài khoản cá nhân. Một Facebook login có thể quản lý nhiều Page.
4. Kiểm tra riêng quyền Page, eligibility Live, điểm phát RTMPS, phiên LiveVideo và nguồn bình luận. Mỗi lỗi có hành động rõ như “Kết nối lại Facebook”, “Chọn Page khác”, “Chờ xét duyệt”.
5. Xem trước KOL và sản phẩm, xác nhận bắt đầu; chỉ hiển thị đang phát khi backend xác nhận state và egress phù hợp. Khi timeout tạo live, hiện đang đối soát; không cho bấm lại để tạo live trùng.
6. Trong live, hiển thị bình luận đúng phiên, trạng thái KOL, lỗi kết nối và điều khiển dừng. Khi kết thúc, xác nhận trạng thái từ backend; không tự xóa video lưu.

Không đưa App Secret, Page token, User token, `secure_stream_url`, cấu hình LLM/Zep hoặc chi tiết hạ tầng vào luồng bán hàng. Không thêm Facebook JS SDK/FedCM chỉ vì có beta mới; Page grants và OAuth server hiện hữu cần được kiểm chứng riêng.

## Trạng thái và hợp đồng đề xuất

| Tình huống                                | UI                                              | Backend/DB cần chứng minh                                                                 |
| ----------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Chưa kết nối                              | Nút kết nối theo role                           | OAuth adapter/config có thật                                                              |
| Thiếu quyền hoặc đã thu hồi               | Lý do ngắn, kết nối lại chủ động                | Granted permissions/tasks và token lifecycle thực; requested scopes không phải grants     |
| Chưa đủ điều kiện Live                    | Hướng dẫn theo Page                             | Eligibility/account age/followers/review/thị trường; không suy đoán từ số follower đơn lẻ |
| Đã kết nối nhưng chưa có live control     | Hiện đúng khả năng hiện hữu                     | `oauth_adapter_available` độc lập `live_control_available`                                |
| Chưa rõ kết quả tạo live                  | Đang kiểm tra phiên, khóa thao tác trùng        | Idempotency ledger và reconciliation                                                      |
| Chưa có bình luận                         | Phân biệt chưa ai bình luận với mất kết nối     | Collector/subscription health, last observed time, binding exact LiveVideo                |
| Quota/backoff                             | Thời gian thử lại nếu backend có, không đếm giả | Retry policy và provider usage; không refresh liên tục từ UI                              |
| Metric không có quyền/bị gỡ/chưa sẵn sàng | Nhãn lý do, dấu trống                           | `status`, nguồn, unit, version, cửa sổ, `fetched_at`; không biến thành 0                  |
| KOL bị moderation/budget chặn             | Lý do và nút thao tác đúng role                 | Quyết định authoritative phía server                                                      |

DTO dự kiến chứa capability state/reason, `checked_at`, `next_retry_at` và account/session reference đã lọc. Đây chưa phải public API mới. Giữ ID Meta dưới dạng string; không gửi tenant lấy từ callback Facebook. Client chỉ gọi Gateway; platform secrets không vào localStorage/sessionStorage/analytics/error logs. `packages/contracts` chỉ chứa DTO dùng chung thật; không thêm schema trùng giữa Site và Studio.

## Backlog đồng bộ

| ID API | Phần Web và tiêu chí nghiệm thu                                                                                                     |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| FB-00  | Test DTO trên version đã được backend chọn; không cấu hình Graph version trong browser                                              |
| FB-01  | Nhiều Page, từ chối một phần scope, reconnect, revoked Page/tasks, callback replay, sai tab/tenant; owner/admin khác viewer         |
| FB-02  | Hiện subscription/collector health thật; duplicate/edit/delete và hai phiên cùng Page không làm nhầm bình luận                      |
| FB-03  | Page eligibility, RTMPS destination, preview và quyền phù hợp; không lộ stream key                                                  |
| FB-04  | Start/end LiveVideo, outcome unknown, egress failure và rollback state theo backend                                                 |
| FB-05  | Progressive disclosure; trạng thái loading/empty/error/permission/cancel/retry; keyboard/focus/screen reader; đo 320/390/768/1440px |
| FB-06  | Backoff từ backend, request cancellation/deduplication, không retry storm sau reconnect                                             |
| FB-07  | Disconnect, yêu cầu xóa dữ liệu và cache invalidation; role/tenant luôn kiểm tra ở server                                           |
| FB-08  | Catalog/claim duyệt, moderation và budget; comments độc hại không thay cấu hình, RAG hoặc lệnh hệ thống                             |
| FB-09  | Tách metric cũ và media views mới; không suy doanh thu từ views/reactions; fixtures không xuất hiện trong production                |
| FB-10  | Capability tương lai chỉ hiện khi có endpoint/quyền; không hứa Commerce Order Management đã sunset                                  |
| FB-11  | Screencast App Review đúng luồng thật, role và scope của người dùng bên ngoài                                                       |
| FB-12  | Canary thật trước public rollout: reconnect/start/comments/AI/media/end và recovery                                                 |

Nguồn [Live API](https://developers.facebook.com/docs/live-video-api/), [Page webhook](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-pages), [Insights changes](https://developers.facebook.com/docs/graph-api/changelog/version25.0), kiểm tra 21/09/2026. Không quảng bá Group automation đã ngừng hoặc Commerce Order Management bị sunset. [v26 changelog](https://developers.facebook.com/docs/graph-api/changelog/version26.0).

## Mô phỏng và AI

MiroFish chưa chạy trong Livento; wrapper cục bộ không tạo quyền API Facebook. Nếu sau này có job mô phỏng được duyệt, UI phải ghi rõ “Mô phỏng”, giả định, nguồn, thời điểm và trạng thái pending/cancelled/failed. Tách dataset và biểu đồ khỏi số liệu Page/khách hàng thực. Không dùng phần trăm mô phỏng làm kết quả chiến dịch đã xảy ra.

## Kiểm chứng của lượt này

Ngày 22/09: `npm run test:unit --prefix apps/studio` pass **23 unit + 26 API/client/action tests**; production build/TypeScript pass. Facebook tests kiểm tra evidence thiếu/sai, quyền declined/expired, token hết hạn và không suy LIVE eligibility từ grants. API đã pass gate 14 module và batch webhook có test nhiều Page/tenant, rebatched retry, lỗi DB giữa batch, chữ ký sai, giới hạn 1.000 updates và ID lớn.

Browser responsive và Facebook/AI canary chưa được tính là hoàn tất. Chủ ứng dụng đã đăng nhập Facebook; Meta còn yêu cầu xác minh Developer trước khi vào App Dashboard. Checklist backend: `Livento-API/docs/runbooks/facebook-app-page-setup.vi.md`. Không lưu số điện thoại, mã SMS, token hoặc thông tin tài khoản thật trong tài liệu Git.
