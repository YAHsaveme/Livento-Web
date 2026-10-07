# P0-FB-028: bảng quản trị hệ thống

Studio có route nội bộ `/quan-tri-he-thong`, mặc định không tồn tại trong router. Bật riêng `VITE_P0_PLATFORM_ADMIN_ENABLED=true` khi build để mở route; flag API `LIVENTO_PLATFORM_ADMIN_ENABLED` vẫn phải được người vận hành bật. Không có liên kết quản trị trong menu doanh nghiệp.

Trang chỉ đọc dữ liệu từ `GET /api/v1/platform-admin/dashboard`. Không dùng dữ liệu demo, kể cả khi flag demo Studio được bật. API tắt trả trạng thái chưa bật; 401/403 hiển thị không có quyền; lỗi mạng, 429, 503 hoặc response sai phạm vi hiển thị dữ liệu không khả dụng. Số liệu có phạm vi `local`, `dev` hoặc `real`; `unknown` và `unsupported` không được đổi thành số 0. Dữ liệu quá một phút được đánh dấu đã cũ và có nút tải lại.

Người vận hành cấp mã truy cập qua đường quản trị riêng của API. Mã phải có `token_type=platform_admin`, `role=platform_admin`, issuer `livento-platform-admin`, audience `livento-platform-admin-api` và hạn sử dụng còn hiệu lực. Nhập mã vào ô mật khẩu trên trang; không đặt mã trong URL hay biến môi trường Vite. Kiểm tra claim phía Web chỉ là điều kiện hiển thị; API xác minh chữ ký, allowlist và quyền cho từng request.

Mã quản trị sử dụng sessionStorage riêng `livento.platform_admin.access_token` và không được gửi sang API doanh nghiệp hoặc `/auth/refresh`. Đăng xuất, hết hạn, thay danh tính hoặc rời trang sẽ hủy lượt đọc hiện tại và loại dữ liệu cũ khỏi màn hình. API merchant transport cũng từ chối token quản trị bị đặt nhầm vào session doanh nghiệp.

Bộ lọc hỗ trợ 24 giờ, 7 ngày hoặc 31 ngày; phân trang 25, 50 hoặc 100 doanh nghiệp, offset tối đa 10000. Response phải khớp khoảng thời gian và phân trang đã yêu cầu. Trạng thái kinh doanh đang live không chứng minh có tín hiệu phát bên ngoài; phút đã dùng là ghi nợ ròng sau hiệu chỉnh trong khoảng đã chọn và có thể âm. Chỉ các mã lý do hiệu chỉnh/kết thúc được duyệt sẵn mới được hiển thị, không render mô tả tự do từ backend.

Kiểm chứng local:

```powershell
npm run build --prefix apps/studio
npm run test:api --prefix apps/studio
npm run test:pwa --prefix apps/studio
npm run test:visual:platform-admin --prefix apps/studio
```

Browser check tự mở hai Vite server riêng tại 4188/4189, có thể đổi port gốc bằng `LIVENTO_PLATFORM_ADMIN_TEST_PORT`. Test đi qua SiteRouter và App thật với API fixture, đo 390/1440 px; ảnh nằm trong `output/playwright/028-platform-admin/` đã ignore. Đây không phải bằng chứng nghiệm thu với provider thật.

# Additive business metrics (028b)

The same read-only, default-off dashboard displays recorded activation cohorts, terminal
execution success/incidents, exact-generation live duration, booked credit grants/usage/signed
adjustments, configured low-balance thresholds and top-five usage concentration. Cohort repeat
live counts stay unknown until the seven-day follow-up is complete. A restart of one business
session is not a second live. Top-five opaque merchant IDs use the entire selected window,
independent of merchant pagination.

Price, four provider cost rates and low-balance threshold come from explicit API operator
configuration. Missing inputs stay unknown; supplied zero is displayed as zero. Estimated cost
and margin are labeled “Ước tính cấu hình”; they do not establish paid revenue, observed spend
or cash refunds. Orders, GMV, conversion, viewers per live and answered-comment rates remain
unsupported without attribution producers. Negative signed adjustments and estimated margin
are valid; non-finite values and malformed top-five records fail parsing.

`apps/studio/tests/fixtures/platform-admin-{dashboard,business}.golden.json` are exact copies
of authenticated PostgreSQL handler outputs from API `docs/testdata`. Browser checks exercise
available/unknown business states and top five at 390/1440 px. Only their window/page transport
envelopes are adapted to browser requests; backend range semantics are verified by API tests.
Existing claim/flag, GET-only, expiry, logout, identity/filter race and failure-state checks remain.
