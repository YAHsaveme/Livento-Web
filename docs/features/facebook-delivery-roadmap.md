# Lộ trình thực thi Facebook — 22/09/2026

Kế hoạch chuẩn nằm trong `Livento-API/docs/architecture/facebook-delivery-roadmap.vi.md`. Mục tiêu Web là một luồng có trạng thái thật: kết nối → chọn Page → kiểm tra quyền và phiên → chuẩn bị KOL/sản phẩm → phát → bình luận/AI → dừng.

| Mốc | Phần Web                                                                                       | Điều kiện bàn giao                                                                    |
| --- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| M0  | Dùng skill/CLI đã ghim; nguồn `Livento-API/docs/architecture/local-toolchain-2026-09-22.vi.md` | Không tự áp theme, upload source hoặc thay dependency ứng dụng                        |
| M1  | Granted permissions, Page tasks, danh sách Page đầy đủ, reconnect                              | Không suy quyền từ requested scopes hoặc nhãn connected                               |
| M2  | Comment health, duplicate/edit/delete, mất kết nối và retry                                    | Sự kiện đúng tenant/session; không gọi lỗi thành “chưa có bình luận”                  |
| M3  | Create/status/end, RTMPS destination và egress                                                 | Không lộ stream URL/token; khóa tạo trùng khi outcome unknown                         |
| M4  | Hoàn thiện trạng thái và accessibility                                                         | DTO/OpenAPI/client khớp; keyboard/focus; desktop/tablet/mobile                        |
| M5  | Moderation/catalog/RAG/budget/AI/media                                                         | Không biến comment thành lệnh; không trộn simulation vào số thật                      |
| M6  | Posts/media, Insights, Messenger, Catalog, Ads/CAPI theo capability                            | Chỉ hiển thị thao tác backend/quyền thực hỗ trợ; mọi thao tác tạo chi phí vẫn bị khóa |
| M7  | Review evidence, lỗi hành động được, vận hành và rollback                                      | Không tự submit/publish/deploy hoặc đổi quyền Meta                                    |
| M8  | Canary Page thật được phép                                                                     | Bằng chứng end-to-end; local fixture không chứng minh production                      |

Các ID FB-00…FB-12 và yêu cầu chi tiết giữ tại [backlog Web](facebook-integration.md). M1/M2 đang ưu tiên; những mốc còn lại chưa được coi là hoàn tất. Version v20 có deadline 24/09/2026 theo hồ sơ nguồn; cấu hình môi trường phải được kiểm tra trước ngày đó.

376 skill mới đã được cài local; 9 CLI độc lập và helper Archify/UI UX đã chạy kiểm tra cơ bản. Skill chuyên biệt dùng tên riêng và gọi rõ ràng để tránh tự bật workflow không liên quan. Đây là trạng thái công cụ, không là bằng chứng các tích hợp Facebook/AI đã chạy thật.

Ngày 22/09: M1 đã có permissions thực, phân trang Page và nút reconnect; M2 đã tách receipt theo từng Page/sự kiện nhưng chưa project vào AI. Studio pass 23 unit + 26 API tests và build; API pass gate 14 module. M1/M2/M4 vẫn chưa hoàn tất. Meta Developer đang yêu cầu xác minh tài khoản sau khi chủ ứng dụng đăng nhập; chưa có App/Page canary. Checklist: `Livento-API/docs/runbooks/facebook-app-page-setup.vi.md`.

Nguồn skill được kiểm tra lại ở `Livento-API/docs/architecture/source-reviews/2026-09-22/source-audit.json`: 37 nguồn, 12 repository có commit mới so với snapshot trước. Hash local vẫn khớp bản đã cài; commit upstream mới không tự được coi là đã cài hoặc tương thích. Các thay đổi runtime phải được kiểm tra riêng với CLI ghim version.
