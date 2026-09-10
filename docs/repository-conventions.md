# Quy tắc bố trí frontend

| Vị trí                                                     | Nội dung và điều kiện thêm mã                                                                       |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `apps/studio/src/features/<feature>/`                      | Tính năng có UI/client/schema/styles cùng trách nhiệm; hiện có runtime-operations và studio-actions |
| `apps/studio/src/api/`                                     | Transport/session chung và các client theo nghiệp vụ                                                |
| `apps/studio/src/studio/`, `studio-experience/`            | Component/state composition của Studio hiện hữu; chỉ chuyển dần khi sửa đúng nghiệp vụ              |
| `apps/studio/src/site/`, `customer/`, `auth/`, `realtime/` | Những miền UI đã có; giữ import/route ổn định khi mở rộng                                           |
| `apps/studio/src/styles/`                                  | Token, nền tảng và style thực sự dùng chung                                                         |
| `apps/studio/tests/`, `tools/`                             | Test hiện hữu và automation dành riêng Studio                                                       |
| `apps/site/app/`                                           | Route/layout theo Next App Router; không ép chuyển vào `src` để giống Vite                          |
| `apps/site/components/`, `lib/`, `tests/`, `tools/`        | Component, thư viện và kiểm chứng của Site                                                          |
| `packages/contracts/`                                      | DTO, route, auth và analytics dùng chung; không import React runtime hoặc backend                   |
| `deployments/studio/`, `deployments/site/`                 | Build/runtime config cho từng image frontend                                                        |
| `tools/assets/`                                            | Tạo asset phục vụ frontend, có thể dùng Python; đây không phải API server                           |
| `docs/architecture/`, `docs/runbooks/`                     | Quyết định migration frontend và hướng dẫn vận hành PWA                                             |
| `docs/features/`, `docs/evidence/`, `docs/migration/`      | Thiết kế có phạm vi, bằng chứng và lịch sử chuyển đổi                                               |

App entrypoint đi qua feature/component rồi tới client/contracts. Tránh import chéo nội bộ hai app; nếu cả hai cần cùng dữ liệu thì cân nhắc `packages/contracts`, không nhân bản. Không tạo package mới cho abstraction chỉ có một người dùng.

Tên component PascalCase, hook bắt đầu bằng `use`, module TypeScript giữ quy ước của vùng đang sửa. Feature mới dùng kebab-case; SCSS dùng BEM. Các tên bắt buộc của Next, lockfile, service worker và renderer là contract với công cụ nên giữ nguyên.

Không có quy tắc bắt mọi file dưới một số dòng cố định. Tách khi có trách nhiệm riêng có thể đặt tên rõ, giảm phụ thuộc và kiểm thử được. Không tạo sẵn `repositories`, `services`, `utils` hoặc thư mục rỗng khi chưa có implementation.

`node_modules`, `.next`, `dist`, build/cache và test output có giá trị khi chạy cục bộ nhưng không phải nguồn cần quản lý phiên bản. Công cụ kiểm tra bỏ qua chúng; không xóa asset hoặc report bằng chứng chỉ vì không có import trong TypeScript.

Xem [hướng dẫn đóng góp](../CONTRIBUTING.md), [kiến trúc frontend](architecture.md), [hợp đồng chuyển từng route](architecture/frontend-strangler-contract.md) và báo cáo rà soát (bằng chứng nội bộ, lưu riêng).
