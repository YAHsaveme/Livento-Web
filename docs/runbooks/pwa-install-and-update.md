# PWA install and update runbook

## Mục tiêu

LIVENTO có thể được cài từ trình duyệt như một Progressive Web App trên máy tính và điện thoại mà không giả vờ là ứng dụng native. PWA cung cấp biểu tượng, cửa sổ standalone, lối tắt và lớp vỏ giao diện ngoại tuyến. Livestream, bình luận thời gian thực, tải media, đăng nhập và mọi thao tác thay đổi dữ liệu vẫn cần kết nối mạng.

Ứng dụng Windows, macOS, iOS và Android chỉ được bật nút tải khi có URL bản phát hành chính thức đã ký. Không thay URL PWA bằng tệp native chưa được xác minh.

## Điều kiện phát hành

- Production phải chạy trên HTTPS. `localhost` chỉ dùng cho kiểm thử cục bộ.
- `/manifest.webmanifest`, `/sw.js` và các biểu tượng dưới `/pwa/` phải trả về `200` cùng origin với ứng dụng.
- `/sw.js` và `/manifest.webmanifest` phải dùng `Cache-Control: no-cache, no-store, must-revalidate`.
- Asset có tên băm dưới `/assets/` có thể dùng `public, max-age=31536000, immutable`.
- Service worker không được precache API, token, phản hồi người dùng hoặc media livestream dung lượng lớn.

## Kiểm tra trước khi phát hành

Từ `apps/studio`:

```powershell
npm ci
npm run test:unit
npm run build
npm run test:pwa
npm audit --audit-level=high
```

`test:pwa` xác minh manifest, kích thước icon, precache không trùng lặp, giới hạn lớp vỏ ngoại tuyến, loại API/media và cache headers của Nginx/Vercel.

Chạy production preview, sau đó kiểm tra trang tải trên desktop và mobile:

```powershell
npm run preview -- --port 4174
$env:LIVENTO_VISUAL_BASE_URL = "http://127.0.0.1:4174"
$env:LIVENTO_VISUAL_SURFACES = "download"
npm run test:visual:surfaces
```

Regression toàn bộ bề mặt dùng production preview cho marketing/PWA và một Vite
development server riêng cho Studio demo. Hai cờ demo không được dùng trong build:

```powershell
$env:VITE_LIVENTO_ENABLE_DEMO_DATA = "true"
$env:VITE_LIVENTO_ENABLE_DEMO_AUTH = "true"
npm run dev -- --port 5174

$env:LIVENTO_VISUAL_BASE_URL = "http://127.0.0.1:4174"
$env:LIVENTO_STUDIO_VISUAL_BASE_URL = "http://127.0.0.1:5174"
npm run test:visual:surfaces
```

Trong DevTools > Application:

1. Manifest có `display: standalone`, icon 192, 512 và maskable 512.
2. Service worker ở trạng thái activated và scope là `/`.
3. Cache Storage không chứa `/api/`, video, audio, access token hoặc phản hồi tài khoản.
4. Bật Offline rồi tải lại `/tai-ung-dung`; lớp vỏ giao diện vẫn mở và hiển thị trạng thái ngoại tuyến.
5. Tắt Offline; các lời gọi API hoạt động lại. Không có cam kết rằng thao tác thực hiện khi mất mạng đã được xếp hàng.

## Luồng cài đặt

- Chrome/Edge/Android: giao diện dùng `beforeinstallprompt` khi trình duyệt cung cấp; người dùng vẫn phải xác nhận.
- iPhone/iPad: hướng dẫn người dùng mở bằng Safari, chọn Chia sẻ, sau đó chọn Thêm vào Màn hình chính.
- Trình duyệt không hỗ trợ prompt: hướng dẫn dùng mục Cài đặt ứng dụng/Tạo lối tắt trong menu trình duyệt.
- Khi đã chạy standalone, trang tải hiển thị trạng thái đã cài thay vì tiếp tục thúc ép cài đặt.

## Cập nhật và an toàn dữ liệu

`registerType: prompt` giữ phiên bản đang chạy cho đến khi bản mới sẵn sàng. Giao diện yêu cầu người vận hành lưu thay đổi Studio trước khi bấm Cập nhật. Bản mới chỉ kích hoạt sau hành động rõ ràng của người dùng.

Không thêm Background Sync cho thao tác nghiệp vụ nếu chưa có idempotency key, hàng đợi mã hóa và màn hình giải quyết xung đột. Không lưu JWT, refresh token hoặc payload riêng tư trong Cache Storage.

## Rollback

1. Phát hành lại commit frontend ổn định gần nhất.
2. Giữ `/sw.js` ở chế độ revalidate để trình duyệt nhận worker rollback.
3. Nếu worker hỏng nghiêm trọng, phát hành một worker cùng scope chỉ gọi `registration.unregister()` và xóa đúng cache mang namespace LIVENTO; không xóa cache không thuộc ứng dụng.
4. Xác minh lại bằng cửa sổ sạch và thiết bị đã từng cài PWA.
