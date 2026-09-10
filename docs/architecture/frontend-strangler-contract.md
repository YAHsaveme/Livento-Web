# Frontend strangler contract

## Mục tiêu

Livento chuyển từ React/Vite sang Next.js App Router theo từng route, không viết
lại Studio trong một lần. Package `packages/contracts` là nguồn sự thật không phụ thuộc
framework cho nhận diện thương hiệu, hotline/email, route, navigation, thứ tự
migration và design token.

## Trạng thái triển khai 2026-08-28

`apps/site` hiện là shadow runtime Next.js 16 standalone, chưa nhận traffic
production. Vite vẫn phục vụ ứng dụng chính và là rollback artifact. Shadow đã
có các bề mặt sau:

| Route            | Trạng thái | Phạm vi                                                        |
| ---------------- | ---------- | -------------------------------------------------------------- |
| `/`              | Ready      | Trang chủ marketing dùng asset thật và shared brand/navigation |
| `/dang-nhap`     | Ready      | Login API, cookie refresh, redirect nội bộ an toàn             |
| `/dang-ky`       | Ready      | Đăng ký API và validation dùng chung với Vite                  |
| `/quen-mat-khau` | Ready      | Yêu cầu reset không tiết lộ email có tồn tại                   |
| `/studio`        | Partial    | Chỉ project launcher; realtime Studio vẫn do Vite vận hành     |

Project launcher lấy workspace, stream và AI host qua Livento API Gateway. Nó
không gọi AI upstream trực tiếp và không dùng mock data. Liên kết sang Vite chỉ
truyền `intent=new` hoặc `project=<id>` để mở đúng giao diện. Vite không tạo hoặc
nhân bản backend record từ URL; dự án terminal vẫn cần người dùng xác nhận trong
thư viện.

### Cấu hình shadow

- `LIVENTO_API_ORIGIN`: origin HTTPS của Livento Gateway. Chỉ development được
  dùng HTTP. Giá trị không được chứa credential, path, query hoặc fragment.
- `NEXT_PUBLIC_LIVENTO_VITE_ORIGIN`: origin Vite hiện tại để project launcher
  chuyển người dùng sang Studio có thể rollback.
- `npm run dev`: chạy shadow trên cổng `4180`.
- `npm run build`: tạo Next standalone output.

`proxy.ts` tạo nonce theo request và Content Security Policy, bỏ qua `/api` và
static asset. API same-origin `/api/v1` được rewrite tới Gateway khi có
`LIVENTO_API_ORIGIN`. Access token chỉ tồn tại trong bộ nhớ JavaScript; refresh
token tiếp tục do backend quản lý bằng cookie HttpOnly.

## Bất biến phát hành

1. Vite vẫn là runtime đang phục vụ và artifact rollback cho tới khi parity gate
   của toàn bộ route đã đạt.
2. `studio-layout.html` là renderer độc lập, không thuộc SiteRouter và không được
   di chuyển ngầm cùng route `/studio`.
3. Studio là wave `studio-last`; chỉ cutover sau khi LiveKit, recorder, reconnect,
   comment bridge, accessibility, mobile và browser E2E đạt parity.
4. Vite và Next phải import cùng `@livento/web-contract`; không sao chép route,
   thông tin liên hệ hoặc token sang một file riêng.
5. AI Runtime luôn đi qua Livento backend facade. Frontend không gọi trực tiếp
   repository/runtime AI upstream.

## Thứ tự migration

| Wave          | Phạm vi                                                                 | Cổng bắt buộc                                                            |
| ------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `marketing`   | Trang chủ, sản phẩm, KOL AI, giới thiệu, pháp lý, liên hệ, tải ứng dụng | Route parity, SEO, visual desktop/mobile, accessibility                  |
| `auth`        | Đăng nhập, đăng ký, lời mời, quên mật khẩu                              | Cookie/session parity, CSRF, redirect, error states                      |
| `commerce`    | Thanh toán và kết quả                                                   | Idempotency, webhook reconciliation, không log PII                       |
| `integration` | OAuth callback đa nền tảng                                              | State/PKCE, allowlist redirect, token không ra browser log               |
| `studio-last` | Studio realtime                                                         | LiveKit/media/comment/recording parity, load, canary, rollback rehearsal |

## Cổng tự động

- `npm run test:unit` xác nhận route duy nhất, navigation hợp lệ, Studio luôn ở
  wave cuối và thông tin Hotline/Email đúng.
- `npm run build` xác nhận shared package được TypeScript và Vite tiêu thụ.
- `npm run test:visual:surfaces` xác nhận các bề mặt desktop/mobile không tràn,
  không lỗi console và giữ nội dung tiếng Việt bắt buộc.
- Docker frontend copy `packages/contracts` trước `npm ci`, bảo đảm local package tồn tại
  trong build context tái lập được.
- Job `frontend-next-shadow` chạy contract test, audit, lint, typecheck và build
  độc lập. Lỗi shadow không làm Vite mất khả năng rollback.
- `deployments/site/Dockerfile` tạo image standalone chạy bằng user
  không đặc quyền; image này chưa nằm trong cutover production.

## Quy tắc cutover

Mỗi route có deployment flag và có thể quay về Vite độc lập. Chỉ xóa route Vite
sau ít nhất một chu kỳ canary không vi phạm SLO, không tăng lỗi frontend và đã
thử rollback. Không thêm thư viện chỉ để chuẩn bị; dependency mới cần use case,
owner, bundle budget, security review và test.

Nguồn triển khai chính thức: [App Router](https://nextjs.org/docs/app),
[`transpilePackages`](https://nextjs.org/docs/pages/api-reference/config/next-config-js/transpilePackages),
[Content Security Policy](https://nextjs.org/docs/app/guides/content-security-policy),
[Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) và
[Backend for Frontend](https://nextjs.org/docs/app/guides/backend-for-frontend).
