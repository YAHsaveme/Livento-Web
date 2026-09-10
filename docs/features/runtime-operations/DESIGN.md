---
name: LIVENTO — Vận hành AI
description: Giao diện thao tác theo hợp đồng AI dành cho tài khoản vận hành nền tảng được cấp quyền.
colors:
  ink-950: "#07142f"
  ink-900: "#092d61"
  paper: "#fffefe"
  soft: "#dbe7f6"
  muted: "#a9b7ce"
  cyan: "#5ce1e6"
  line: "rgba(226, 232, 240, 0.16)"
  line-strong: "rgba(226, 232, 240, 0.28)"
  delete: "#b42335"
  delete-label: "#ffffff"
typography:
  body:
    fontFamily: "Aptos Display, Segoe UI Variable Display, Segoe UI, ui-sans-serif, system-ui, sans-serif"
  headline:
    fontSize: "clamp(1.8rem, 5vw, 2.8rem)"
  field-label:
    fontWeight: 550
  action:
    fontWeight: 650
  result:
    fontSize: "13px"
    lineHeight: 1.6
rounded:
  control: "8px"
spacing:
  xs: "8px"
  sm: "12px"
  field: "20px"
  workspace: "24px"
  desktop-workspace: "40px"
components:
  button-primary:
    backgroundColor: "{colors.cyan}"
    textColor: "{colors.ink-950}"
    rounded: "{rounded.control}"
    padding: "12px 20px"
    typography: "{typography.action}"
  button-delete:
    backgroundColor: "{colors.delete}"
    textColor: "{colors.delete-label}"
    rounded: "{rounded.control}"
    padding: "12px 20px"
    typography: "{typography.action}"
---

# Design System: LIVENTO — Vận hành AI

## Overview

Tài liệu này ghi nhận màn hình `/van-hanh-ai` sau lần sửa giao diện cuối, theo định hướng navy/cyan đã chấp nhận trong `docs/runtime-operations-direction.md`. Phạm vi là công cụ cho người vận hành nền tảng có tài khoản thuộc danh sách được cấp quyền. Các trường kỹ thuật, mã tài nguyên và JSON phục vụ nhóm này; không chuyển chúng thành yêu cầu đối với người bán trong luồng Studio thông thường.

Giữ tinh thần phòng điều hành có hướng dẫn của `DESIGN.md` gốc và nguyên tắc từng bước của `PRODUCT.md`. Tài liệu cục bộ không thay thế thiết kế toàn sản phẩm. Token và font dưới đây ghi theo mã đang dùng, kể cả những giá trị khác tài liệu gốc: `apps/studio/src/styles/_root.scss` và `apps/studio/src/features/runtime-operations/runtime-operations.scss`. Token `--livento-*` ở `packages/contracts/styles/tokens.scss` là bộ chia sẻ riêng; màn hình này hiện tham chiếu `--ink-*`, `--paper`, `--soft`, `--cyan` trực tiếp.

## Colors

Cyan dùng cho hành động chính, liên kết và nhóm đang chọn. `ink-950` làm nền trường nhập và kết quả; nhóm được chọn dùng `ink-900`, viền và chữ cyan. `paper` dành cho nội dung chính, `soft` cho nhãn và mô tả, `muted` cho hướng dẫn phụ. Viền dùng hai mức `line` và `line-strong`.

Thao tác DELETE dùng màu `delete`, chữ trắng và biểu tượng `Trash2` cả trước và trong bước xác nhận. Màu này được khai báo trực tiếp tại stylesheet tính năng, không phải token đỏ toàn cục.

## Typography

Kế thừa font sans-serif của Studio ở `:root`, không khai báo Inter riêng cho màn hình. Tiêu đề trang dùng cỡ chữ co giãn trong frontmatter. Nhãn trường có độ đậm 550; legend và nút thao tác 650. Mô tả đầu trang có line-height 1.65; hướng dẫn trường 1.5. Vùng kết quả dùng 13px/1.6; khối schema dùng 13px. Các cỡ và độ đậm khác kế thừa stylesheet hoặc phần tử HTML, không có thang chữ riêng trong tính năng.

## Layout

Khung rộng tối đa 1200px, căn giữa. Dưới 800px: padding `24px 16px 80px`, một cột, khoảng cách workspace 24px. Nhóm chức năng nằm trên biểu mẫu, cuộn ngang, có lời nhắc vuốt; nhóm hiện tại tự cuộn vào vùng nhìn thấy khi tải catalog, đổi nhóm hoặc thay đổi kích thước điều hướng. `ResizeObserver` theo dõi chính phần tử `nav` và được ngắt khi effect dọn dẹp, giúp giữ lựa chọn nhìn thấy khi chuyển từ desktop sang mobile.

Từ 800px: padding `40px 32px 100px`, lưới `220px minmax(0, 1fr)`, khoảng cách 40px. Điều hướng chuyển thành cột trái và ẩn lời nhắc vuốt. Header giới hạn 70ch. Trường nhập cách nhau 20px, hàng hành động tự xuống dòng với khoảng cách 12px. Các vùng lưới và biểu mẫu dùng `min-width: 0` để tránh ép rộng trang.

Nút nhóm, nút hành động, liên kết trở về và trường nhập có min-height 44px. Checkbox nâng cao có kích thước 20px, nằm trong nhãn cao tối thiểu 44px. Vùng schema cuộn ở max-height 320px; kết quả cuộn ở 480px, cho phép ngắt dòng dài bằng `pre-wrap` và `overflow-wrap: anywhere`.

Bằng chứng DOM được cung cấp cho các chiều rộng 320, 390, 768 và 1440px ghi nhận overflow trang bằng 0, nhóm đang chọn hiển thị đầy đủ và minimumTarget 44px. Ảnh tương ứng đã được đối chiếu; vùng đệm đen bên ngoài trang thuộc công cụ capture. Đây là bằng chứng fixture cho các viewport đó, không phải chứng nhận mọi trạng thái, mọi thiết bị hoặc AI production.

Kiểm tra bổ sung sau khi desktop 1440px ổn định rồi thu về 390px ghi nhận nhóm “Dữ liệu sản phẩm” nằm trong vùng điều hướng: cạnh trái/phải khoảng 24.275/177.962px, so với vùng nav 16/374.4px; `visible: true`, overflow trang bằng 0. Số đo và ảnh sau resize đã được đối chiếu, không suy rộng thành kiểm thử mọi kích thước trung gian.

## Elevation & Depth

Tính năng không thêm bóng đổ cho panel: phân lớp bằng nền navy và viền mảnh trên nền trang Studio hiện hữu. Trường nhập kế thừa vòng focus `0 0 0 3px rgba(92, 225, 230, 0.12)` từ stylesheet gốc; đây là tín hiệu tương tác.

## Shapes

Nút, trường nhập, thông báo và vùng kết quả bo góc 8px. Viền cấu trúc dày 1px. Icon Lucide đi cùng nhãn văn bản: `ArrowLeft` 18px, `Play`, `Square` và `Trash2` 17px. Không dùng emoji.

## Components

- **Điều hướng:** `nav` có tên truy cập “Nhóm chức năng AI”; nút hiện tại có `aria-current="page"`. Nhóm được suy ra từ catalog, không cố định thứ tự trong UI. Mặc định mở “Dữ liệu sản phẩm”; khi đổi nhóm ưu tiên GET không có tham số bắt buộc, rồi GET khác, rồi thao tác đầu tiên.
- **Biểu mẫu theo schema:** chỉ mở một thao tác mỗi lần. `OperationFields.tsx` dựng trường path/query và body, resolve `$ref`/`anyOf`, dùng select cho enum/boolean, input số có giới hạn, textarea cho chuỗi và JSON object/array. Trường có nhãn, dấu bắt buộc và thuộc tính `required`; `actor` bị loại khỏi biểu mẫu thường. Đây không phải trình dựng mọi dạng JSON Schema: chế độ JSON nâng cao hỗ trợ cấu trúc lồng, chuỗi rỗng và `null`.
- **Chi tiết nâng cao:** checkbox mở textarea “Nội dung yêu cầu JSON”, có `aria-label` và `aria-describedby` trỏ đến hướng dẫn. Nội dung cấp gốc phải là JSON object. Schema đặt trong `details`/`summary` để mở theo nhu cầu. Văn bản hướng dẫn nêu backend xác định người duyệt từ tài khoản đăng nhập.
- **Thực thi:** khi đang chờ, khóa nhóm, chọn thao tác, fieldset và nút gửi; nút bị khóa có opacity 0.6 và cursor chờ. DELETE yêu cầu bấm lần hai với nhãn “Xác nhận xóa dữ liệu này” và thông báo `role="alert"`; thay đổi biểu mẫu hoặc lựa chọn hủy trạng thái xác nhận.
- **Dừng chờ:** nút `Square` gọi AbortController phía trình duyệt. Trạng thái `role="status"` nói rõ: “Đã dừng chờ kết quả. Thao tác trên hệ thống AI có thể vẫn đang chạy.” Không diễn đạt thành hủy tác vụ ở máy AI.
- **Phản hồi:** trạng thái tải có `role="status"`, lỗi có `role="alert"`. JSON được định dạng trong `pre` có `tabIndex={0}`; âm thanh dùng native `audio controls` có tên truy cập; tiến độ stream cập nhật văn bản kết quả và giữ tối đa 32.000 ký tự. Khi chưa tải được catalog, liên kết đăng nhập giữ `returnTo=%2Fvan-hanh-ai`.
- **Focus và chuyển động:** `:focus-visible` có outline cyan 2px, offset 3px; trường nhập còn kế thừa viền và vòng focus toàn cục. Tính năng không khai báo animation hoặc transition riêng. Chưa có kiểm thử trình đọc màn hình đầy đủ được chứng minh trong bộ bằng chứng này.
- **Ranh giới vận hành:** `client.ts` lấy catalog và thực thi qua backend Livento; browser không gọi nhà cung cấp AI trực tiếp. Request dùng phiên đăng nhập, khóa idempotency mới cho mỗi lần gửi và AbortSignal. UI không thay thế việc kiểm tra quyền ở backend; các tài khoản ngoài danh sách vận hành không thuộc đối tượng sử dụng màn hình này.

Nguồn hành vi: `apps/studio/src/features/runtime-operations/RuntimeOperations.tsx`, `OperationFields.tsx`, `contracts.ts` và `client.ts` trong cùng thư mục. Lần chấm ba sửa lỗi của reviewer ghi nhận đã giải quyết: nhóm mobile nhìn thấy, thông báo dừng chờ trung thực, DELETE có icon thùng rác và xác nhận đỏ. Phạm vi kết luận đó là ba sửa lỗi; kiểm tra resize bổ sung ở trên ghi theo mã và bằng chứng DOM/ảnh, không gán kết luận reviewer khi chưa nhận được.

## Do's and Don'ts

- **Do** giữ navy/cyan, trường có nhãn tiếng Việt và một thao tác đang mở; giữ chi tiết hợp đồng trong công cụ vận hành hoặc phần nâng cao.
- **Do** phân biệt dừng chờ ở browser với dừng công việc trên hệ thống AI; hiển thị kết quả và lỗi nhận được trung thực.
- **Do** giữ nhóm hiện tại trong vùng cuộn, focus rõ và điều khiển chính cao tối thiểu 44px.
- **Don't** đưa credential AI vào browser hoặc coi việc ẩn giao diện là kiểm soát quyền.
- **Don't** biến token cục bộ thành thay đổi nhận diện toàn sản phẩm; không ghi đè `DESIGN.md` gốc theo tài liệu này.
- **Don't** biến dữ liệu fixture hoặc kết luận sửa giao diện thành tuyên bố xác nhận chất lượng AI production.
