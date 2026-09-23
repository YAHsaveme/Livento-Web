# Rà soát nguồn Facebook — 21/09/2026

Bổ sung cuối ngày: [Permissions Reference](https://developers.facebook.com/documentation/development/permissions) giải quyết tên scope canonical và tách quyền đọc UGC, ghi vào FB-01/02. Kiểm tra nguồn skill cuối lúc 14:53 UTC bao phủ 37 repository, 27 không đổi/10 có diff so với lần 09:46; các entrypoint SKILL.md trong 10 diff mới không đổi. Chi tiết HEAD/compatibility ở [hồ sơ skill API](../../../Livento-API/docs/architecture/skill-source-review-2026-09-21.vi.md); không suy ra runtime đã tương thích hoặc đã được cài.

Kế hoạch hiện tại chỉ ưu tiên Facebook. Xem [Facebook trong Studio](facebook-integration.md) và hồ sơ chi tiết `Livento-API/docs/architecture/source-review-2026-09-21.vi.md`.

| Thay đổi đã đọc từ nguồn chính chủ                                              | Tác động Web / ID backlog                                                                                                                                                 |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Graph v20.0 ngừng **24/09/2026**                                                | FB-00: cần chủ môi trường xác nhận version; `.env.example` không chứng minh production. [Versions](https://developers.facebook.com/docs/graph-api/changelog/versions/)    |
| Commerce Order Management bị loại trên mọi version **27/10/2026**, đã chặn v26+ | FB-10: không hứa nhập đơn Facebook qua API này. [v26](https://developers.facebook.com/docs/graph-api/changelog/version26.0)                                               |
| Nhiều Insights metrics cũ bị gỡ khi v26 phát hành                               | FB-09: metric registry, missing khác zero, tách định nghĩa reach/media views. [v25](https://developers.facebook.com/docs/graph-api/changelog/version25.0)                 |
| Live cần điều kiện tài khoản, Page/profile và quyền riêng                       | FB-01/03/05: Page OAuth không đồng nghĩa được phát live. [Live](https://developers.facebook.com/docs/live-video-api/)                                                     |
| Page webhook, polling và SSE là cơ chế khác nhau                                | FB-02: hiển thị health dựa trên backend, không gọi receipt là AI đã nhận. [Comments](https://developers.facebook.com/documentation/live-video-api/interact-with-viewers)  |
| Facebook Login beta có Web FedCM opt-in                                         | Chưa áp dụng; không thay Page OAuth bằng một nút login mới mà mất grants. [Meta blog](https://developers.facebook.com/blog/post/2026/08/27/new-from-facebook-login-beta/) |

Web reader từng lỗi 429; browser đã đọc được những hợp đồng dẫn trên. Postman overview chính thức đọc được nhưng collection detail timeout. GitHub topic chỉ để khám phá; không dùng community SDK làm bằng chứng quyền chính thức. Giới hạn vùng và entitlement của Page Việt Nam vẫn cần xác minh trong app/dashboard được cấp quyền.

Upstream skill: ECC và open-kritt đổi commit; MiroFish không đổi, tree không có SKILL.md. Đã kiểm tra 481 file manifest cục bộ khớp trước đợt bổ sung skill mới. MiroFish là ứng dụng Flask/Vue với LLM/Zep Cloud, không phải tính năng Facebook của Studio; không chạy hoặc gửi dữ liệu. Đề xuất bỏ chỉ dẫn ưu tiên TikTok lỗi thời trong wrapper, giữ ranh giới AI/product-spec và phân biệt mô phỏng với dữ liệu thực. Chi tiết immutable commit/diff ở hồ sơ API.

Lịch rà soát hiện hữu đã chuyển sang Facebook: thứ Hai 09:00 Asia/Saigon, chỉ thông báo thay đổi cần xử lý. Hạn 24/09 đến trước lịch kế tiếp 28/09 nên không chờ kỳ tuần để kiểm tra version triển khai.

Đợt bổ sung đã sàng lọc 32 repository, cài 5 skill phù hợp và cập nhật 3 entrypoint ECC; 542 hash file sau cài khớp. Xem [ma trận nguồn và quyết định](../../../Livento-API/docs/architecture/skill-source-review-2026-09-21.vi.md). Automation chỉ đọc, không nâng/cài skill hoặc runtime toàn cục. Skill mới dùng được từ lượt tiếp theo; không tự thay đổi thiết kế hoặc gửi dữ liệu dự án.

[Kế hoạch notification](notification-platform.md) liên kết cùng 12 mục NT-00–NT-11 với API, bao gồm inbox/preference, email migration, outbox/dedupe, retry/unknown outcome, privacy và kiểm thử tải. 500.000/phút là peak giả định, chưa phải công suất đã kiểm chứng; dữ liệu giả lập không vào KPI thật. [Biên bản kiểm chứng](../../../Livento-API/docs/architecture/source-reviews/2026-09-21/validation.md) ghi rõ những kiểm tra đã chạy và gate còn mở.
