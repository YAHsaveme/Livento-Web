# Làm việc với Livento-Web

Đọc [README](README.md), [kiến trúc](docs/architecture.md), [quy tắc bố trí mã](docs/repository-conventions.md), [PRODUCT](PRODUCT.md) và [DESIGN](DESIGN.md). Tuân thủ hướng dẫn trong app đang sửa, đọc hướng dẫn đúng phiên bản trong dependency Next trước khi sửa app Site.

## Ranh giới trách nhiệm

`apps/studio` là ứng dụng Vite hiện hữu; `apps/site` là Next shell chuyển đổi từng route. Giữ cả hai đến khi có parity/canary/rollback được kiểm chứng. `packages/contracts` là nguồn chung cho route, auth, analytics và DTO; không tạo bản sao riêng trong từng app. Database, quyền authoritative và credential AI thuộc Livento-API.

Feature mới đặt cạnh UI/client/styles của nghiệp vụ đó. PascalCase cho component React, `useCamelCase` cho hook, camelCase cho hàm/biến; tên thư mục feature mới dùng kebab-case. Giữ tên file theo framework như `page.tsx`, `layout.tsx`, `proxy.ts`. Go `snake_case` không phải quy tắc đổi tên TypeScript.

SCSS nguồn đặt gần feature/component; `_partial.scss` cho phần được dùng bằng `@use`, entrypoint giữ thứ tự cascade rõ ràng. Dùng BEM `block__element--modifier`; style dùng chung phải có người sử dụng cụ thể. Không đổi CSS trong dependency/build output. Không tách file chỉ vì đạt một số dòng cố định; ưu tiên trách nhiệm, giao diện có kiểu và khả năng kiểm thử.

Thiết kế mobile trước: một cột ở màn hình hẹp, mở rộng bằng `min-width`, tránh overflow, control đủ vùng chạm, nhãn/focus rõ và hoạt động bằng bàn phím. UI bán lẻ dùng tiếng Việt dễ hiểu; chi tiết kỹ thuật nằm sau thao tác nâng cao, phân quyền vẫn được backend thực thi. Bổ sung loading/empty/error/permission/cancel phù hợp, không dùng dữ liệu giả để che lỗi API.

## Lệnh kiểm tra

```powershell
npm run setup
npm run check:structure
npm run format:check
npm test
npm run typecheck
npm run lint
npm run build
npm run test:pwa
npm run audit
```

Mỗi app có lockfile riêng; dùng `npm ci` qua `setup`, cập nhật dependency trong đúng app và review lockfile đi kèm. Root có Prettier được khóa phiên bản bằng lockfile riêng; `setup` cài cả công cụ root lẫn dependency của hai app. `lint` hiện chạy ESLint của Site; `typecheck` kiểm tra cả Studio và Site. Build tạo CSS đã biên dịch trong thư mục bị ignore.

Test client/action ở vị trí test hiện có; thêm regression theo rủi ro thực tế. Với sửa layout, đo viewport 320/390/768/1440 và resize khi nội dung thay đổi. Ghi lại dữ liệu fixture hay backend/AI thật; browser check không thay cho canary livestream thật.

## Review và phát hành

PR mô tả vấn đề, thay đổi hành vi, kết quả kiểm tra và ảnh/số đo nếu sửa UI. Nêu tương thích `/api/v1`, session/cookie và renderer `studio-layout.html` nếu bị ảnh hưởng. Không commit secret, node_modules, dist, `.next`, log hoặc file tạm.

CODEOWNERS phải được quản trị viên gắn với đội thực tế và ruleset review/status check khi đưa lên repository tổ chức; file này không tự bật branch protection. Báo cáo nhạy cảm theo [SECURITY](SECURITY.md). Hướng dẫn PWA và cutover nằm trong [chỉ mục tài liệu](docs/README.md).

## Định dạng thống nhất

`.prettierrc` quy định 2 khoảng trắng, dấu nháy kép, dấu chấm phẩy, dấu phẩy cuối và xuống dòng LF, print width 100. Chạy `npm run format` để định dạng và `npm run format:check` để kiểm tra. `.prettierignore` giữ nguyên lockfile, file Next sinh tự động, assets và output; `.gitignore` loại tài liệu nội bộ khỏi lượt format. Không dùng Prettier để thay cho ESLint hoặc typecheck.
