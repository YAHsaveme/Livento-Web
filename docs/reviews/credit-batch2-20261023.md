# Web batch 2 — Credit, 23/10/2026

Worktree `wt-ux-web-b2`, nhánh `ux/web-batch2-credit-20261023`, nền `b905c4e`. Nền này chưa chứa lô Web 1. Không SSH, merge, deploy hoặc thay production.

## Kết quả

- Một formatter trong `packages/contracts/src/credit.ts`: định dạng vi-VN, rút gọn xuống một chữ số thập phân, giữ dấu âm, phân biệt số dương rất nhỏ với zero. Không đổi mili giây ghi sổ, API, giá hoặc đơn cũ.
- Ô đồng xu + số trên Studio, popover có workspace, quy đổi, cập nhật, giữ chỗ, nạp/lịch sử. Đủ trạng thái tải/lỗi/thấp/hết/Free/quyền truy cập; bàn phím, chạm, Escape và trả focus. Không phát thông báo đọc số sau mỗi lần cập nhật.
- Một luồng đọc số dư cho mọi module: vào Studio, đổi workspace, focus/visibility, tín hiệu sau nạp, đổi trạng thái phiên; khi live đọc mỗi 15 giây. Không chạy đồng hồ trừ credit hoặc tự tính khả dụng bằng số dư trừ giữ chỗ.
- Trang “Credit & sử dụng”: số dư, sử dụng theo phiên, credit từ đơn đã cấp thành công, điều chỉnh gần nhất, Chi tiết. Lỗi ngân sách không chặn credit; ẩn USD/ngưỡng kỹ thuật, giữ thông báo hậu quả nếu backend khóa/hạ cấp.
- Giá, topup, checkout, kết quả thanh toán, BillingHistory, CSV, lịch sử phiên và cảnh báo dùng credit. Quyền lợi hiển thị từ `live_credit_minutes`; kết quả/đơn cũ từ `credit_grant_ms` đã đóng băng.
- Site Next đọc catalog hiện có và dùng formatter chung. Thêm fixture email-preview dùng cùng formatter; không gửi email hoặc sửa template Go.

## Điều chỉnh so với phân tích

- Chi tiết/lịch sử cũng dùng một chữ số thập phân theo yêu cầu triển khai; thời gian tính phí chính xác vẫn ở Chi tiết.
- Cột “Thời điểm đối soát” dùng `settled_through`, không gọi nhầm thành thời điểm bắt đầu live. API hiện chỉ trả ID phiên nên hiển thị ID rút gọn.
- Lịch sử cộng credit chỉ khẳng định các đơn `paid` + `granted`. API summary chỉ có điều chỉnh gần nhất, chưa có lịch sử đầy đủ hoàn/điều chỉnh.
- Menu thao tác nhỏ trên mobile giữ Góp ý/Làm mới truy cập được. Icon đăng xuất giữ tên truy cập; không xóa thao tác để nhường chỗ cho credit.
- Popover dùng nền đặc để chữ phía sau không xuyên qua. Skin sáng được kiểm tra riêng cho ô/popover; không thêm công tắc theme toàn Studio.

## Kiểm tra thật

| Kiểm tra                                      | Kết quả                                                                                          |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `prettier --check .` ở gốc                    | Qua                                                                                              |
| TypeScript Studio + site                      | Qua                                                                                              |
| ESLint site                                   | 0 lỗi; 1 cảnh báo có sẵn ở `apps/site/lib/api.ts:52`                                             |
| `test:unit` Studio, không `--test-isolation`  | 456 test trực tiếp + 270 test qua bộ API/bundle, đều qua                                         |
| `test:api` riêng                              | 241 test qua                                                                                     |
| Contracts                                     | 16 test qua, gồm biên formatter                                                                  |
| Site `node --test tests/*.test.ts`            | 11 test qua                                                                                      |
| Build Studio + site                           | Qua                                                                                              |
| `test:pwa`                                    | Qua; API/media không bị cache                                                                    |
| `test:visual:qa-journeys`                     | Qua toàn bộ 5 script, 390/1280px                                                                 |
| `test:visual:surfaces`                        | Qua; không lỗi JS/tràn ngang                                                                     |
| `test:visual:live-credit`                     | 40 tổ hợp desktop/390px × sáng/tối × 10 trạng thái; thêm giá/checkout/email-preview ở 390/1440px |
| `npm audit --audit-level=high`, gốc + hai app | Không kết luận được: môi trường chặn endpoint registry npm                                       |

Server xem giao diện riêng ở `5174`, `VITE_LIVENTO_ENABLE_DEMO_DATA=true`, `VITE_LIVENTO_ENABLE_DEMO_AUTH=true`, PID `23036`; đã dừng đúng PID sau kiểm tra. QA journeys tự dựng server riêng; chạy demo tắt để lỗi API của fixture không bị dữ liệu demo che mất. Script QA nhận `LIVENTO_QA_PORT` để tránh cổng dùng chung.

`npm ci` bị giới hạn quyền cache/mạng. Dependencies được sao chép cục bộ từ worktree Web 1 có lockfile Studio/site cùng SHA256, rồi liên kết contracts về đúng worktree lô 2; không thay dependency hoặc lockfile.

Ảnh ở `output/playwright/credit-batch2/`: `low-390-dark-chip.png`, `low-390-dark-popover.png`, `low-1440-light-popover.png`, `pricing-390.png`, `checkout-390.png`, `email-preview-390.png`. Ảnh QA khác ở `output/playwright/qa-batch2/`.

## Cần đối chiếu khi gộp

- `components/layout.tsx` thêm slot credit và menu mobile (thay đổi nhỏ); `App.tsx` và `AccountControls.tsx` cũng có thể chạm lô Web 1.
- Template email thật và nội dung sự kiện API vẫn thuộc lô API. Fixture Web xác nhận quy tắc hiển thị, không chứng minh email production đã đổi.
- Chưa kiểm thử với thanh toán thật hoặc 5 chủ shop; dữ liệu visual là fixture, không phải số dư khách hàng thật.
