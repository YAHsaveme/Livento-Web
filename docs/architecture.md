# Kiến trúc frontend

Frontend có hai runtime và một package hợp đồng. `apps/studio` cung cấp ứng dụng Vite đầy đủ; `apps/site` phục vụ Next migration từng bước; `packages/contracts` giữ route, auth, analytics và DTO dùng chung. Cài dependency và build không import source Go hoặc AI.

Hướng dependency: entrypoint/route → feature → component/hook/client → contract và transport chung. Feature không tự giữ credential provider. Các control gọi usecase Livento qua `/api/v1`; media sử dụng URL/token có scope do backend cấp. Dữ liệu mock chỉ được bật rõ ràng ở môi trường dev và không thay lỗi API production.

Client API được chia thành workspaces, hosts, streams, media, broadcast, runtime, voices, avatars, platforms, moderation, budget và analytics. `src/api.ts` giữ facade tương thích; `transport.ts` tập trung session và response envelope, `helpers.ts` xử lý chuyển đổi và lỗi. Upload media đi qua ticket → storage PUT → complete → signed library URL; không chuyển bearer Livento cho storage.

`features/runtime-operations` là công cụ platform operator cho 44 operation trong hợp đồng backend AI. Catalog bao gồm schema để dựng biểu mẫu và JSON nâng cao. Giao diện không quyết định quyền; backend kiểm tra user ID trong allowlist và thay actor khi duyệt. Không dùng quyền owner workspace để mở dữ liệu AI toàn cục.

SCSS đặt gần tính năng; phần dùng chung đặt trong styles. Mỗi entrypoint `@use` các partial theo thứ tự rõ ràng. Di chuyển URL asset phải dựa trên vị trí source partial. CSS được tạo trong build là đầu ra; không sửa thủ công. Component mới dùng BEM, min-width breakpoint, keyboard focus và layout một cột trước.

CI riêng chạy contracts, API client, PWA, analytics, auth, lint, typecheck/build và dependency audit. Browser verification phải đo DOM ở các viewport cần hỗ trợ và tách rõ fixture với AI thật. Unit test không thay thế kiểm chứng streaming, model/GPU, kênh bán hàng và egress trên hạ tầng thực.

Xem `../Livento-API/docs/architecture/repository-boundaries.md` từ root repository cho kiến trúc tổng thể, inventory hợp đồng và ownership.
