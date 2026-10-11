# Khôi phục phiên Studio, 11-10-2026

## Đã xác minh

- Log S1 auth-service: hai POST `/refresh` kết thúc cách nhau 3,557 ms, 401 rồi 200 lúc 14:04:49Z. Web cũ không single-flight; clearTokens xoá `livento.studio.open-session`. Test race hai request gần hết hạn thất bại trên code cũ, qua với một refresh dùng chung giữa các ApiTransport cùng base URL.
- Snapshot App cũ không đọc merchant preparation và binding đã lưu. Khi mở từ launcher, GuidedLiveStudio ép về bước script; effect hydration bỏ qua phiên vừa mở. Với Facebook, còn dùng số destination ID để xác định channel, dù binding Facebook nằm ở `external_session_id`.
- Mutation browser: dùng App cũ với phần còn lại mới thì ready ở bước 2; dùng GuidedLiveStudio cũ với App mới thì ready ở bước 3. Mã mới qua F5/mở lại phiên ready ở bước 5, tải script đã tạo, giữ nháp chưa lưu khi F5, desktop 1440 và mobile 390. Đây là fixture trên App/component thật, **chưa** khẳng định toàn bộ nguyên nhân của phiên production 70fabaf4 (không có browser trace thời điểm xảy ra).

## Sửa

- Một promise refresh cho các caller cùng base URL. Revision của credential chặn 401/200 đến muộn xoá/ghi đè token mới và chặn refresh hồi sinh logout. Protected request 401 đến muộn thử lại bằng token đã được làm mới.
- Chỉ logout chủ động xoá open-session và script draft. Expiry giữ chúng; redirect dùng đường dẫn, query và hash hiện tại, giữ returnTo. Pending command/eligibility auth vẫn bị xoá để tránh tái sử dụng quyền cũ.
- Network/5xx/malformed refresh response báo lỗi tạm thời, giữ credential, không chuyển ngay về login. Auth 401 thực sự mới clear credential.
- Snapshot đọc script/preparation, khôi phục receipt từ **binding server đã lưu đúng Runtime/generation/script set/approved versions**, không tự bind/generate/start. Hydrate bước sau snapshot và khi recovery đến muộn; giữ thao tác chuyển bước thủ công sau lần hydrate.
- onResumeMerchantScript nạp cả generation đã hoàn thành, không chỉ generation đang chạy. Nháp sửa tay lưu sessionStorage theo tenant/session/preparation/product và văn bản server gốc; không dùng lại nếu server text khác, không áp vào sản phẩm đã approved. Logout xoá nháp.
- Review độc lập phát hiện recovery chậm chiếm busy/ghi preparation cũ trong lúc người dùng bắt đầu soạn mới. Recovery hoàn thành nay chỉ đọc, không lấy busy; snapshot scope/generation/action epoch phải còn đúng và idle sau mỗi await. Generation đang chạy cũng không được resume nếu một thao tác mới đã bắt đầu. Ba test delayed generation/preparation/running tái hiện thất bại trước sửa, qua sau sửa.

## Polling / giới hạn

- Poll status 10 giây; comment readiness 15 giây. Script poll **2 giây**, tối đa **15 phút** (450 lần), không phải mỗi 15 phút. Snapshot khởi tạo và tải dữ kiện sản phẩm dùng Promise.all/Promise.allSettled, nên có nhiều request cùng chạm cửa sổ refresh 30 giây.
- Tất cả transport, CustomerApi, runtime operations, realtime và auth bootstrap đều gọi refreshSession chung. Refresh single-flight xử lý nguồn va chạm trên một trang. Script follow dừng khi context không còn đúng sau await, tránh ghi kết quả sang phiên khác.
- Nhiều tab/browser process vẫn có thể rotate cookie chung; API grace ~10 giây chưa được bật vì cần atomic same-successor và revoke-family an toàn. Xem runbook của API cùng đợt.
- Nếu script/binding/runtime không đọc được hoặc binding stale, Studio không coi phiên là sẵn sàng; cần đồng bộ lại. Không tự start provider để “khôi phục”. Phiên terminal không được mở lại như active.

## Kiểm chứng

- Unit/API: parallel expiry, stale refresh 401, stale request 401, explicit logout/in-flight success, expiry persistence, 5xx/network, stale binding generation/runtime/set/version, completed generation recovery, draft scope/base text/logout.
- Browser: `node tools/test-session-recovery.cjs` (App thật, delayed GET preparation, fixture API); `node tools/test-auth-return-path.cjs` (LoginPage thật và safe returnTo). Cả hai chạy trong gate visual guided-facebook hiện có.
- Test mới không gọi Meta/LemonSlice/LiveKit/Gemini. Live production verification cần Anh cho phép riêng sau deploy.
