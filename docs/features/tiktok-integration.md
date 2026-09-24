# TikTok trong Livento Studio

Phạm vi: apps/studio. Dùng API của Livento qua /api/v1; không đưa TikTok token, refresh token hoặc stream key vào browser. Giữ luồng Studio chọn KOL trước rồi mở dần các bước. Không sửa ai-livestream-commerce-vn.

## Luồng sử dụng

Kênh bán hàng → TikTok: chọn tài khoản, kiểm tra quyền, cấp thêm video.publish khi cần. Chủ doanh nghiệp/quản trị viên mới có thao tác cấp quyền, refresh, ngắt kết nối và đăng video; viewer xem thông tin. Lỗi tải tài khoản có thông báo và nút tải lại.

Chọn Chuẩn bị video để đăng để lấy creator info hiện hành. Form cho chọn video ready thuộc workspace từ thư viện, xem trước và kiểm tra thời lượng thật. Người dùng tự nhập mô tả, chọn quyền riêng tư, tương tác, khai báo thương mại/AI và xác nhận trước khi gửi. Thay nội dung/lựa chọn làm mất xác nhận cũ. Không chọn trước quyền riêng tư; các option/giới hạn lấy từ TikTok. Paid partnership không đi cùng SELF_ONLY. Video URL phải là HTTPS; TikTok còn yêu cầu domain/prefix đã được xác minh.

Sau khi gửi, giữ publish receipt theo tenant/account trong session storage của tab. Bấm đúp chỉ tạo một yêu cầu. Trạng thái được kiểm tra tuần tự, dừng khi hoàn tất, lỗi hoặc đạt giới hạn. Timeout chưa rõ kết quả được khóa để khách hàng kiểm tra trước khi gửi lại. Tab storage không phải bảo đảm idempotency phía server và không thay thế lịch sử xuất bản bền vững.

Cập nhật tự động từ TikTok là phần có thể mở rộng. Số thông báo và thời điểm lấy từ webhook_activity thực của tài khoản; refresh mỗi 30 giây khi phần này đang mở và trang đang hiển thị. Có loading/error; dữ liệu lỗi không tự biến thành số 0. Nội dung phần này phản ánh xử lý thông báo, không chứng minh đủ quyền LIVE hoặc đồng bộ mọi nghiệp vụ.

## Tương ứng backend và UI

Các đường dẫn dưới đây đều có tiền tố /api/v1/workspaces/{tenantId}/platforms/tiktok.

| Backend                                   | UI hoặc tự động hóa                                                           |
| ----------------------------------------- | ----------------------------------------------------------------------------- |
| GET /readiness?connection_id=...          | Quyền của tài khoản, cấu hình và webhook_activity                             |
| GET /connections/{id}/profile             | Tên/hồ sơ mới nhất của tài khoản                                              |
| GET /connections/{id}/videos              | Thư viện video công khai với phân trang                                       |
| POST /connections/{id}/videos/query       | Đọc lại thông tin và số liệu từng video                                       |
| POST /authorize, POST /token              | Chọn và cấp quyền qua TikTok, callback hiện có                                |
| GET /connections/{id}/creator-info        | Privacy options, giới hạn thời lượng, cấm tương tác                           |
| POST /connections/{id}/posts/video/direct | Xác nhận đăng video từ thư viện qua PULL_FROM_URL                             |
| POST /connections/{id}/posts/status       | Tiến trình tự kiểm tra và nút kiểm tra lại                                    |
| GET /connections/{id}/posts               | Lịch sử dùng chung giữa các thiết bị, phân trang 50 mục                       |
| Worker webhook TikTok                     | Phần Cập nhật tự động hiển thị số đếm, pending/processing/failed và thời điểm |
| Generic connection refresh/revoke         | Nút theo quyền trong PlatformPanel                                            |
| Destination Vault + LiveKit egress        | Luồng thiết lập và bắt đầu phiên live hiện có; yêu cầu ingest chính thức      |

## Tình trạng và phần việc còn mở

Đã triển khai direct video UI, role/error states, creator restrictions, consent, biên nhận trong tab và theo dõi webhook. Chưa hoàn tất FILE_UPLOAD/chunk từ thiết bị, photo/inbox, giao diện operator replay, TikTok Shop/Business đầy đủ hoặc LIVE canary. Không gọi catalog hoặc mock data là tính năng đã tích hợp.

TikTok Shop OAuth đã chấp nhận chính xác các seller authorization domain chính thức, từ chối URL lookalike, credentials trong URL và port ngoài chuẩn. Shop API dùng token/shop cipher riêng; không dùng Login Kit token.

Các hướng dẫn chuẩn: [Content Sharing Guidelines](https://developers.tiktok.com/docs/en/content-sharing-guidelines), [Direct Post](https://developers.tiktok.com/docs/en/content-posting-api-reference-direct-post), [Post Status](https://developers.tiktok.com/docs/en/content-posting-api-reference-get-video-status). Kế hoạch tổng thể và nguồn đã đánh giá nằm tại Livento-API/docs/architecture/tiktok-platform-integration-plan.vi.md.

## Kiểm chứng

Chạy từ apps/studio:

```powershell
npm run test:unit
npm run typecheck
npm run build
npm run dev -- --host 127.0.0.1 --port 4276 --strictPort
```

Fixture tại /tests/fixtures/tiktok-publishing.html sử dụng component và hook thật với API stub cục bộ có nhãn mô phỏng. Không gọi TikTok thật. Có các tình huống owner, viewer, thiếu scope, lỗi tải, gửi gián đoạn và receipt harness; video HTTP cố ý làm nút đăng bị chặn. Fixture không là Vite production entry.

Bằng chứng 11/09/2026: 39 unit/API tests đạt; typecheck/build đạt. Form đã kiểm tra 360, 390, 768, 1024 và 1440px không tràn ngang; lựa chọn có vùng chạm tối thiểu 44px. Browser xác nhận privacy trống, interaction restrictions, disclosure, consent bị hủy sau sửa caption, viewer không có thao tác ghi, tải lại khi lỗi, bấm đúp một lần gửi, receipt và uncertain state còn sau reload. Phần Cập nhật tự động cũng đã kiểm tra refresh và không tràn ngang ở cả 5 kích thước; số liệu fixture chỉ là mẫu kiểm thử. Kiểm tra này không chứng minh upload/post thật, app audit, TikTok webhook delivery hoặc phát LIVE thành công.

## OAuth callback dùng một lần — 12/09/2026

- Studio lưu state do backend phát hành cùng tenant/platform và thời điểm vào sessionStorage của tab; không lưu authorization code hoặc token.
- Callback đối chiếu chính xác state với yêu cầu đã bắt đầu. Sai state, thiếu yêu cầu hoặc quá hạn đều quay về hướng dẫn kết nối từ Studio.
- Backend cần migration `000035_platform_oauth_one_time_states` trước khi nhận OAuth: state được consume trong PostgreSQL trước khi gọi provider. Mã lỗi `OAUTH_STATE_UNAVAILABLE` yêu cầu bắt đầu luồng mới.
- Giao diện chụp callback một lần và giữ promise kể cả khi exchange lỗi, tránh gọi lại do React StrictMode. Sau thành công hoặc lỗi kết thúc, xóa query khỏi URL mà vẫn giữ đúng trạng thái trên màn hình.
- Nếu phiên Livento hết hạn, hiển thị đăng nhập với returnTo cục bộ để tiếp tục callback trong cùng tab. Khi người dùng đăng nhập bằng tài khoản khác, backend vẫn kiểm tra actor đã khởi tạo yêu cầu.
- Callback khởi tạo từ phiên bản cũ cần bắt đầu lại sau nâng cấp. Thứ tự phát hành: database, backend, frontend. Không thay đổi dự án AI.

Kiểm chứng cục bộ: 42 test frontend (23 unit và 19 API/logic), TypeScript/build và PWA qua. Fixture `tests/fixtures/oauth-callback.html` chạy component thật với API giả lập: TikTok và Shop thành công/lỗi chỉ đổi mã một lần, sai state không đổi mã, TikTok hết phiên hiển thị đăng nhập. Trạng thái thành công còn nguyên sau xóa URL; không tràn ngang tại 360/768/1440 px. Fixture không nằm trong entry production và không gọi TikTok. Chưa thay thế nghiệm thu bằng ứng dụng và tài khoản TikTok thật.

## Lịch sử xuất bản — 13/09/2026

Studio tạo request_id UUID trước POST; backend cần migration 000036 và phiên bản hỗ trợ publication ledger. Lịch sử tại Nội dung TikTok được mở theo nhu cầu, có phân trang và giữ mã bài công khai dưới dạng chuỗi. Thành viên chỉ xem được lịch sử; owner/admin có thể cập nhật một biên nhận từ TikTok. Dữ liệu nhạy cảm và URL nguồn không xuất hiện trong lịch sử.

Khi phản hồi tạo bài bị mất, hook đọc lịch sử theo request_id để khôi phục publish_id đã lưu. Không tự gửi lại POST. Trường hợp backend chưa xác định kết quả được giữ nguyên và hướng dẫn kiểm tra tài khoản TikTok. Sau khôi phục, polling trạng thái hiện hữu tiếp tục hoạt động trong tab.

Lịch sử đọc lại database 30 giây khi mở và tab hiển thị; có projection năm Posting webhook vào ledger sau migration 000037 và worker truy vấn provider khi browser đóng sau migration 000038. Đây chưa phải lịch sử mọi video trên TikTok hoặc backfill các bài được tạo trước migration.

Kiểm chứng: 43 unit/API tests qua; TypeScript/build/PWA qua, gồm bản sau tinh chỉnh màu. Browser fixture kiểm tra phân trang hết hai trang rồi làm mới không hiện lại Tải thêm; viewer chỉ có nút đọc lịch sử; lỗi tải có thông báo; mất phản hồi khôi phục accepted/PUBLISH_COMPLETE và số lần tạo bài vẫn là 1 sau bấm lại. Đo 360/768/1440 px không tràn ngang, nút lịch sử cao 44 px. Đã thay màu thời gian theo biến theme để đọc rõ trên nền tối và sửa khóa React trùng trong fixture. Kiểm chứng dùng stub cục bộ, không gọi TikTok thật.

Bổ sung webhook: backend tự cập nhật ledger khi nhận complete/failed/inbox-delivered/publicly-available/no-longer-publicly-available, không cần browser mở. Studio tiếp tục đọc API lịch sử; trong fixture, mô phỏng bài chuyển khỏi công khai làm mã bài biến mất sau chu kỳ tự đọc 30 giây, không cần bấm cập nhật và không gửi thêm yêu cầu tạo bài. Đây là phép kiểm tra liên kết UI với response giả lập; chữ ký, mapping và projection được kiểm tra riêng ở backend bằng unit tests/PostgreSQL. Chưa có kiểm chứng end-to-end webhook production.

## Thư viện video công khai — 13/09/2026

Nội dung TikTok có mục Video công khai trên TikTok dùng Display API thật qua backend. Quyền video.list tách khỏi video.publish; chỉ owner/admin mở luồng cấp quyền, các granted scopes trước đó được giữ trong yêu cầu cấp thêm. Viewer đọc và làm mới metadata được phép sau khi tài khoản cấp quyền. Không tự mở OAuth khi người dùng chỉ mở mục thư viện.

Danh sách tải tối đa 20 video mỗi trang. Cập nhật video dùng Query Videos; video không được trả về sẽ được loại khỏi danh sách hiện tại cùng thông báo. Counter thiếu hiển thị Chưa có dữ liệu, số 0 thật giữ nguyên, số nguyên lớn đi qua API dạng chuỗi và định dạng bằng BigInt. Không render HTML embed hoặc URL không an toàn; ảnh lỗi có placeholder. Số liệu tại thời điểm đọc không phải biểu đồ analytics lịch sử.

45 unit/API tests, TypeScript/build/PWA qua. Fixture browser xác nhận phân trang, video không khả dụng, quota, rỗng, thiếu scope, viewer, và đóng/mở trong lúc tải chậm không bị kẹt. Đo 360/768/1440 px không tràn ngang; nút ít nhất 44 px. Số đếm dài có hàng riêng trên mobile. Chưa gọi Display API với tài khoản thật hoặc kiểm tra URL ảnh/share thật trong browser. API cần phát hành trước Web; không có migration Display riêng, credential vẫn ở database/backend hiện có. Runbook chi tiết trong Livento-API: docs/runbooks/tiktok-display-api.md.

### Đối soát trạng thái khi đóng Studio

Backend có worker kiểm tra các biên nhận đã biết trong cửa sổ 72 giờ với hạn mức dùng chung giữa worker và nút cập nhật trên Studio. Lịch sử nhận `last_status_checked_at` và `automatic_check_expired`, hiển thị lần kiểm tra thành công cùng hướng dẫn kiểm tra tiếp trên TikTok hoặc cập nhật thủ công. Hết thời gian theo dõi không được trình bày thành bài thất bại. Thời hạn 72 giờ là chính sách Livento; webhook vẫn cập nhật sau đó. Cần migration 000038 và cấu hình worker bên API. Fixture có kịch bản `reconciliation-expired` để kiểm tra nội dung này.

### Kiểm tra seller TikTok Shop — 14/09/2026

Backend phân biệt seller với creator/partner và đối chiếu seller khi refresh token. Callback PlatformOAuthCallbackPage xử lý PLATFORM_AUTHORIZATION_REQUIRED cho tiktok_shop bằng hướng dẫn kết nối lại bằng tài khoản người bán. Vẫn dùng exchange một lần, xóa query/authorization code khỏi URL và quay về Studio để bắt đầu yêu cầu mới. Fixture có shop-seller-required; không đổi mã tự động lần thứ hai khi render lại.
