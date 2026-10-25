# Pricing packs — implementation / local verification

## Hiện trạng và thay đổi

Web trước đây hiển thị catalog subscription cũ, topup không hạn và credit chưa
có thông tin lô. Đã chuyển bảng giá public sang bốn gói phút; dùng đúng
49.000đ / 79.000đ / 499.000đ / 1.799.000đ, giải thích thời hạn và không hoàn
phút hết hạn. Trial chỉ ghi do quản trị cấp. Trang marketing dùng “Người dẫn AI”.

CreditChip và billing hiện phút còn lại, hạn gần nhất theo giờ máy người dùng,
cảnh báo trong 24 giờ và các lô còn dùng được. API cũ hoặc thiếu hạn không bị
suy diễn là phút không hạn. Các gói topup cũ không xuất hiện trong bảng bán mới.
Đơn và lịch sử cũ vẫn hiển thị. Đã cập nhật visual fixture và hai ảnh billing.

Contract nằm trong repo API: docs/contracts/credit-packs-v1.md.

## Kiểm tra thực sự đã chạy

- **874 unit/contract tests pass, 0 test fail**: shared contracts 16, Studio 550,
  API-client/credit suites 297, Site 11. Cả Studio và Site TypeScript qua.
- **5/5 visual tools pass tại Vite 4174**: visual-check-surfaces,
  visual-check-comment-readiness, visual-check-guided-facebook,
  visual-check-live-credit, test-credit-commerce. Giữ nguyên cổng/default CI.
- Bổ sung test-review-billing và test-qa-journeys: đều pass ở hai kích thước.
- Đã xem ảnh mobile billing và popover cảnh báo hết hạn; không tràn ngang.
- Prettier chỉ chạy file task ở gốc worktree; git diff --check qua.
- Môi trường máy là Node 22.20.0, dùng dependencies cache sẵn có, không thêm
  dependency hay sửa lockfile. Lệnh npm test gốc dừng tại Site vì Node 22 không
  có --test-isolation=none. Đã chạy riêng 11 test Site không có cờ đó và pass;
  chưa xác nhận npm ci/CI Node 24 theo đúng lockfile.
- Visual surfaces lần đầu thiếu demo-auth nên timeout Studio; chạy lại với
  demo flag chỉ trên tiến trình Vite local và cả năm surface qua. Không sửa env
  production. PayOS/Runtime thật và API deploy chưa được kiểm trên staging.

## Anh cần kiểm

1. Push commit local và chạy CI chuẩn Node 24/lockfile.
2. Triển khai API theo thứ tự trong contract, rồi smoke checkout và expiry.
3. Kiểm nội dung giá, hạn 24 giờ / 7×24 giờ / 30×24 giờ và danh sách nhận trial.

## File thay đổi

- `apps/site/app/(marketing)/page.tsx`
- `apps/site/components/PlanCredits.tsx`
- `apps/studio/artifacts/review-billing/billing-1280.png`
- `apps/studio/artifacts/review-billing/billing-390.png`
- `apps/studio/package.json`
- `apps/studio/src/api/liveCredits.ts`
- `apps/studio/src/components/CreditChip.tsx`
- `apps/studio/src/components/CreditExpiry.tsx`
- `apps/studio/src/components/budget/LiveCreditBlock.tsx`
- `apps/studio/src/components/creditExpiryText.ts`
- `apps/studio/src/customer/TopupPacks.tsx`
- `apps/studio/src/customer/billingText.ts`
- `apps/studio/src/customer/format.ts`
- `apps/studio/src/customer/types.ts`
- `apps/studio/src/site/billing/CheckoutPage.tsx`
- `apps/studio/src/site/home/PricingSection.tsx`
- `apps/studio/src/styles/_credit.scss`
- `apps/studio/src/types.ts`
- `apps/studio/tests/billingText.test.ts`
- `apps/studio/tests/creditChip.test.ts`
- `apps/studio/tests/creditExpiryText.test.ts`
- `apps/studio/tools/fixtures/credit-chip.tsx`
- `apps/studio/tools/test-credit-commerce.cjs`
- `apps/studio/tools/test-review-billing.cjs`
- `apps/studio/tools/visual-check-live-credit.cjs`
- `docs/reviews/pricing-packs-20261025.md`
- `packages/contracts/src/credit.ts`
