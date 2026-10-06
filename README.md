# Livento Web

Frontend Livento được tách độc lập khỏi Go services. Studio là ứng dụng đầy đủ đang dùng; Site là Next.js shell phục vụ quá trình chuyển đổi dần. Giữ cả hai vì Site hiện mới có marketing, auth và trình mở dự án, chưa thay thế toàn bộ Studio.

## Cấu trúc

```text
Livento-Web/
├── apps/
│   ├── studio/                 # React + TypeScript + Vite, Studio đầy đủ và PWA
│   │   ├── src/api/             # Transport chung, 12 client theo chức năng
│   │   ├── src/features/        # Module nghiệp vụ mới, gồm runtime-operations
│   │   ├── src/components/      # Thành phần Studio hiện hữu
│   │   ├── src/site/            # Marketing, auth, privacy, support
│   │   ├── src/styles/          # SCSS nền và partial
│   │   ├── assets/             # Tài nguyên có trong ứng dụng
│   │   ├── tests/              # Hợp đồng, quyền, media, analytics, PWA
│   │   └── tools/              # Kiểm chứng, browser fixture config
│   └── site/                   # Next App Router, Sass, standalone image
│       ├── app/                # Route groups và entrypoints
│       ├── components/
│       └── tests/
├── packages/contracts/         # @livento/web-contract; route/auth/analytics/shared DTO
├── deployments/studio/         # Docker/nginx Vite
├── deployments/site/           # Docker Next standalone
├── tools/assets/              # Công cụ chuẩn bị media frontend
├── docs/                       # Kiến trúc frontend, kiểm chứng, migration
└── package.json                # Điều phối lệnh; app giữ lockfile riêng
```

## Chạy local

Dùng Node 24 LTS; version chính xác của ứng dụng và công cụ nằm trong package/lockfile. Hai app giữ TypeScript version riêng, tránh ép chung trong lần phân tách này. Cài và build frontend không yêu cầu Go hay checkout AI.

```powershell
npm run setup
npm run dev
# Studio: http://localhost:5173
```

Vite proxy `/api/v1` đến các service Livento theo `apps/studio/vite.config.ts`. Có thể cấu hình `VITE_LIVENTO_API_BASE_URL` nếu sử dụng gateway khác; giá trị VITE được đưa vào bundle, tuyệt đối không đặt secret ở đây. Chuẩn bị backend trong `../Livento-API` theo README của API.

```powershell
Copy-Item apps/site/.env.example apps/site/.env.local
npm run dev:site
# Site: http://localhost:4180
```

Trong Site, `LIVENTO_API_ORIGIN` là origin server của API; `NEXT_PUBLIC_LIVENTO_VITE_ORIGIN` phải trỏ tới Studio thực sự đang chạy. Đổi giá trị ví dụ sang `http://localhost:5173` khi dùng lệnh dev ở trên. Các giá trị public chỉ chứa địa chỉ, không chứa khóa.

## Tích hợp AI trong giao diện

Luồng workspace hiện có giữ các chức năng KOL, avatar, catalog, voice profile, preview, media, kênh, comment, kiểm duyệt, budget và analytics. Mọi yêu cầu AI từ browser đi qua Livento-API; LiveKit media sử dụng token phiên được backend cấp.

Trang `/van-hanh-ai` bổ sung giao diện cho 44 thao tác trong hợp đồng backend AI: entity, script set, bản nháp, generation, approval/batch, avatar, session, engine và nghe thử. Danh mục/biểu mẫu đọc schema từ API. JSON nâng cao hỗ trợ cấu trúc lồng nhau và giá trị rỗng/null; quyền phê duyệt do server xác định. Đây là tài nguyên AI dùng chung, chỉ dành cho platform operator được cấu hình ở backend, không mặc nhiên dành cho owner workspace.

Luồng xóa có xác nhận riêng. Dừng chờ kết quả không chứng minh AI đã dừng công việc; tác vụ batch có thao tác hủy riêng. UI hiển thị lỗi thực tế, không tự thay bằng dữ liệu demo.

Trang nội bộ `/quan-tri-he-thong` cung cấp bảng theo dõi hệ thống chỉ đọc, sau flag riêng mặc định tắt và mã truy cập quản trị do người vận hành cấp. Quyền doanh nghiệp không mở được trang này. Xem [hợp đồng và kiểm chứng quản trị](docs/features/platform-admin.md).

## SCSS và quy ước code

Toàn bộ stylesheet nguồn Livento được chuyển sang `.scss`. CSS trong `dist`, `.next`, dependency và trình duyệt vẫn là đầu ra hợp lệ. Stylesheet lớn được chia thành partial, dùng `@use`, giữ thứ tự cascade và đường dẫn tài nguyên. Mỗi feature giữ SCSS gần component; `src/styles` chỉ dành cho phần dùng chung.

Code mới: mobile trước, thêm cột ở breakpoint `min-width`, target tối thiểu 44px, focus rõ, label liên kết control, kết quả dài không làm tràn trang. Dùng BEM `block__element--modifier`; PascalCase cho component, camelCase cho hook/hàm, tên thư mục theo tính năng. Không nhét state/backend orchestration vào component trình bày hoặc nhân bản client HTTP trong mỗi màn hình.

Các responsive rule hiện hữu được giữ khi chuyển SCSS để bảo toàn giao diện. `features/studio-actions` tách 55 thao tác thành 10 nhóm có context rõ kiểu; App giữ state và composition. Xem phạm vi kiểm chứng trong tài liệu kiến trúc.

## Kiểm thử và build

```powershell
npm test
npm run lint
npm run build
npm run test:pwa
npm run audit
```

`npm test` bao gồm các kiểm tra client phân quyền, token, upload media và SSE. Build Studio chạy TypeScript. Next lint/typecheck được thực hiện trong gate của Site. Browser tools hiện có trong từng app hỗ trợ PWA và kiểm tra bề mặt; có thể dùng browser tương tác để đo responsive.

Để thử riêng UI vận hành với handler backend thật và AI giả lập:

```powershell
# Terminal 1, tại Livento-API:
go run ./cmd/ai-connector-service/tools/runtimeops-preview
# Terminal 2, tại Livento-Web/apps/studio:
npm run dev:operations-preview
# http://127.0.0.1:4275/van-hanh-ai
```

Phản hồi fixture có dấu hiệu dữ liệu kiểm thử. Đây không phải nghiệm thu GPU/livestream thật. Xem báo cáo kiểm chứng (bằng chứng nội bộ, lưu riêng).

## Triển khai

```powershell
docker build -f deployments/studio/Dockerfile -t livento-web:local .
docker build -f deployments/site/Dockerfile -t livento-site:local .
```

Nginx/gateway tích hợp nằm ở Livento-API. Tách repository không làm thay đổi `/api/v1`. Vercel config giữ root tại Livento-Web và build `apps/studio`; cấu hình gateway/cross-origin auth theo môi trường triển khai trước khi sử dụng. Không cấu hình browser gọi AI trực tiếp.

CI riêng build/test/audit hai app. Dependency bot chỉ theo dõi dependency frontend. Xem [kiến trúc frontend](docs/architecture.md), [thiết kế màn hình vận hành](docs/runtime-operations-direction.md), và tài liệu kiến trúc ba hệ thống trong `../Livento-API/docs/architecture/repository-boundaries.md`.

## Hướng dẫn làm việc và tình trạng cấu trúc

[Chỉ mục tài liệu](docs/README.md) · [Đóng góp](CONTRIBUTING.md) · [Bảo mật](SECURITY.md).

Dùng `npm run check:structure` để kiểm tra ranh giới/SCSS/lockfile và `npm run typecheck` để kiểm tra kiểu của cả hai app. Xem [quy tắc bố trí mã](docs/repository-conventions.md).

## Định dạng mã

Prettier được pin tại root và cài bằng `npm run setup`. Quy ước chung nằm trong [.prettierrc](.prettierrc); [.prettierignore](.prettierignore) loại file sinh tự động, lockfile và media. Dùng `npm run format` để định dạng hoặc `npm run format:check` để kiểm tra như CI.
