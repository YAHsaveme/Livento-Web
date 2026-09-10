# LIVENTO Frontend

`apps/studio` hiện là React + TypeScript + Vite app cho LIVENTO AI Livestream Operator Console.

## Chức năng chính

- Command Center cho vận hành livestream AI.
- Workspace/Auth, member roles và tenant context.
- AI Host, media profile, prompt policy và config versions.
- Stream lifecycle, LiveKit room, timeline events và emergency-ready controls.
- Platform/TikTok adapter router, normalized livestream schema và media jobs.
- Moderation evaluate, queue và approval actions.
- Assets, realtime SSE view, usage guardrails và audit evidence.

Frontend không gọi AI Runtime trực tiếp. Tất cả action đi qua backend gateway `/api/v1/...`. Dữ liệu demo chỉ được phép khi Vite đang ở chế độ development và cờ demo được bật rõ ràng; production luôn fail closed.

## Local development

```powershell
cd 'D:\Dự án Livento\LIVENTO\Livento\web\landing'
npm install
npm run dev
```

## Build

```powershell
cd 'D:\Dự án Livento\LIVENTO\Livento\web\landing'
npm run build
npm run test:pwa
```

Output nằm tại `apps/studio/dist`.

Brand, Hotline/Email, route, navigation, migration manifest và design token nằm
trong package dùng chung `packages/contracts` (`@livento/web-contract`). Vite hiện tại và
Next.js shell tương lai phải import package này, không tạo bản sao riêng.

## Visual regression và PWA

Chạy production preview cho trang marketing/PWA và dev-only demo server riêng cho Studio:

```powershell
npm run preview -- --port 4174

$env:VITE_LIVENTO_ENABLE_DEMO_DATA = "true"
$env:VITE_LIVENTO_ENABLE_DEMO_AUTH = "true"
npm run dev -- --port 5174

$env:LIVENTO_VISUAL_BASE_URL = "http://127.0.0.1:4174"
$env:LIVENTO_STUDIO_VISUAL_BASE_URL = "http://127.0.0.1:5174"
$env:LIVENTO_BROWSER_PATH = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
npm run test:visual:surfaces

$env:LIVENTO_PWA_BASE_URL = "http://127.0.0.1:4174"
npm run test:pwa:browser
```

Không bật hai cờ demo trong build hoặc deployment production.

## API Gateway

Frontend gọi cùng origin `/api/v1/...`; gateway/Nginx định tuyến sang các dịch vụ backend. Domain production và staging phải vượt qua readiness gate trước cutover.
