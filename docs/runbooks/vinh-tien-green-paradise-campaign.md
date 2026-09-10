# Vịnh Tiên – Green Paradise campaign in Livento Studio

## Phạm vi đã tích hợp

Studio có một bản dựng chiến dịch dùng đúng ba tài nguyên do doanh nghiệp cung cấp:

- ảnh người dẫn: `apps/studio/assets/vinh-tien-ai-presenter.jpg`;
- background: `apps/studio/assets/vinhomes-green-paradise.png`;
- video dự án: `apps/studio/assets/vinh-tien-project-showcase.mp4`.

Kịch bản được chia thành năm cue trong
`apps/studio/src/studio/greenParadiseCampaign.ts`, tổng thời lượng dự kiến 6 phút
30 giây. Khi cue giới thiệu dự án bắt đầu, video được phát không tiếng để không đè
giọng người dẫn; avatar chuyển sang picture-in-picture và tự trở lại chính diện khi
video kết thúc.

## Hai chế độ phát

### Bản dựng xem trước

Khi chưa có LiveAvatar media token, Studio dùng ảnh người dẫn và giọng tiếng Việt
có sẵn trong trình duyệt. Chế độ này dùng để duyệt nội dung, bố cục, video và nhịp
chuyển cảnh. Chuyển động ảnh chỉ là chuyển động xem trước, không được xem là lip-sync
production.

### LiveAvatar production

Khi LiveAvatar LITE đang active và LiveKit đã connected, Studio thay ảnh bằng video
avatar realtime. Mỗi cue được gửi tới endpoint backend `.../live-avatar/.../speak`;
LLM/TTS/LiveAvatar API key không bao giờ đi xuống trình duyệt.

Backend cần các giá trị sau trong secret manager/runtime environment:

```dotenv
LIVEAVATAR_ENABLED=true
LIVEAVATAR_SANDBOX_DEFAULT=false
LIVEAVATAR_DEFAULT_AVATAR_ID=<avatar-id-da-duoc-liveavatar-duyet>
LIVEAVATAR_API_KEY=<secret>

LIVEAVATAR_LLM_BASE_URL=<https-openai-compatible-endpoint>
LIVEAVATAR_LLM_API_KEY=<secret>
LIVEAVATAR_LLM_MODEL=<model-id>

LIVEAVATAR_TTS_BASE_URL=<https-openai-compatible-endpoint>
LIVEAVATAR_TTS_API_KEY=<secret>
LIVEAVATAR_TTS_MODEL=<voice-model-id>
```

TTS phải trả PCM signed 16-bit little-endian, mono, 24 kHz. Sandbox chỉ phù hợp
kiểm tra từng đoạn ngắn vì phiên thử khoảng một phút; chạy đủ kịch bản 5–7 phút cần
avatar production và credits hợp lệ.

## Các bước còn cần thao tác trên nhà cung cấp

1. Xác nhận doanh nghiệp có quyền sử dụng hình ảnh người trong ảnh làm avatar quảng
   bá bất động sản.
2. Tạo custom avatar từ ảnh/video nguồn theo yêu cầu của LiveAvatar và chờ nhà cung
   cấp duyệt.
3. Sao chép Avatar ID vào `LIVEAVATAR_DEFAULT_AVATAR_ID` trong secret manager của
   backend, không đặt trong biến `VITE_*` hoặc mã frontend.
4. Dùng một voice tiếng Việt production đã được doanh nghiệp duyệt; xác nhận cách
   đọc `Vịnh Tiên`, `Vinhomes`, `PRIME Real-estate`, số hotline và các tên riêng.
5. Chạy rehearsal private/unlisted, kiểm tra quyền sử dụng media, phát âm, timing,
   claim pháp lý và hotline trước khi egress sang TikTok, Facebook hoặc YouTube.

## Kiểm tra nội dung trước khi phát

Các số liệu, danh hiệu, quy hoạch, thời gian di chuyển, diện tích tiện ích, tình trạng
giữ chỗ và mô tả đầu tư trong kịch bản là dữ liệu do doanh nghiệp cung cấp. Livento
không tự xác minh các claim đó; người phụ trách nội dung/pháp lý phải duyệt bản cuối
trước mỗi chiến dịch.
