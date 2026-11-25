# Checkpoint tiếp tục film — 2026-11-23

## Trạng thái và blocker hiện tại

- Worktree duy nhất: `Livento-Web-film`, nhánh `feat/homepage-film-20261123`, HEAD vẫn `1fdd2c2` (chưa tạo commit mới).
- Renderer đã kết thúc exit 0. Công cụ xác minh video đã kết thúc exit 0. Không có render/test/server nào do lượt này khởi chạy còn hoạt động.
- Lệnh `git add` và `git commit` đều bị chặn bởi filesystem permission:

```text
fatal: Unable to create 'D:/Livento Project/LIVENTO/_LIVE_MAIN_20261123/Livento-Web/.git/worktrees/Livento-Web-film/index.lock': Permission denied
```

- Git metadata của worktree nằm trong sibling `Livento-Web`, ngoài writable root hiện tại. Không vượt sandbox, không đổi metadata, không copy checkout, không reset/clean/delete. Dừng theo chỉ định khi ghi bị chặn.
- Không sửa repo Studio/API hoặc backup. Không cập nhật hai tài liệu ở parent vì parent cũng ngoài writable root; tài liệu này là checkpoint bổ sung cần coordinator chuyển tiếp.

## Mốc render đã xác minh

- Đã đọc toàn bộ checkpoint cinematic cũ và hai tài liệu master/handoff. Dùng xác nhận Desktop Commander 15:43:41 ICT rằng không có renderer/writer khác; không lặp lại truy vấn Win32_Process bị cấm.
- Resume hero từ cache với timeout screenshot 120 giây và `--only hero-landscape,hero-portrait --reuse-frames`. Không xóa cache/story/log cũ.
- Lần gọi đầu dùng sai đường dẫn ffmpeg tương đối; đã dừng phiên đó bằng Ctrl-C, giữ cache và log. Lần gọi thứ hai dùng đường dẫn tuyệt đối và hoàn tất exit 0.
- Log mới: `apps/site/tools/film/.cache/render-hero-resume-20261123.log` (lần đầu), `render-hero-resume-20261123-b.log` (hoàn tất).
- Cache cuối: hero-landscape 384, hero-portrait 384; story-landscape và story-portrait mỗi bản 990 frame. Hero encode 360 frame, 24 frame dư dùng blend vòng lặp.
- Tám video đều được `verify-files.mjs` giải mã toàn bộ bằng ffmpeg `-v error -xerror`, probe codec/kích thước/fps/thời lượng/số frame/không có audio và đo seam. Exit 0; log `.cache/verify-files-20261123.log`.
- Manifest đo độc lập đã ghi tại `apps/site/tools/film/film.manifest.json`, có hash SHA256, kích thước tệp, codec, số frame, decoded=true, seam cho từng codec. Poster được hash; chưa kiểm tra browser playback hay nghiệm thu trực quan video.

| Bản             | Kích thước | Thời lượng/fps | MP4 bytes | WebM bytes | Seam MP4 / WebM     |
| --------------- | ---------- | -------------- | --------- | ---------- | ------------------- |
| story-landscape | 1920×1080  | 33s / 30       | 3324213   | 3352760    | 0.990762 / 0.993470 |
| story-portrait  | 720×1280   | 33s / 30       | 2248208   | 2103097    | 0.991968 / 0.993814 |
| hero-landscape  | 1920×1080  | 12s / 30       | 1498676   | 1157508    | 0.980013 / 0.984052 |
| hero-portrait   | 720×1280   | 12s / 30       | 825734    | 789070     | 0.971770 / 0.978679 |

## Chỉnh sửa đang dở — chưa được coi là pass

- `visualMedia.ts`: thay contract cũ bằng FilmSource/FilmRendition, hai rendition và helper lấy số liệu từ `filmManifest.ts`.
- **Chưa chạy `sync-contract.mjs`; `packages/contracts/src/filmManifest.ts` chưa tồn tại. Contract hiện chưa hoàn chỉnh/typecheck chưa chạy.** Đây là bước tiếp theo sau khi quyền Git được khôi phục, không dùng placeholder để che lỗi.
- Thêm `sync-contract.mjs`: chỉ chấp nhận manifest có decoded=true cho đủ tám video, sinh `filmManifest.ts` bên trong repo. Syntax check PASS, chưa chạy.
- Homepage test: sửa regex JSX chấp nhận newline; thay yêu cầu xóa tài sản cinematic ở cả hai app bằng kiểm tra Site/contract không chọn đường dẫn cinematic cũ. Giữ nguyên tệp cũ.
- `verify-homepage.mjs`: bổ sung decoded/dropped frames, kiểm tra hướng video, overflow và không request MP4/WebM ở reduced-motion/Save-Data. Syntax check PASS; chưa chạy browser.
- README cập nhật lệnh resume/verify/sync. Các sửa đổi có sẵn của người trước được giữ nguyên.
- `node --check` renderer, verify-files, sync-contract, verify-homepage PASS. `git diff --check` PASS trước lần commit bị chặn.
- Chưa chạy test contract/Homepage, typecheck, lint, Next build hoặc browser playback trong lượt này. Không tuyên bố hero/integration hoàn tất.

## Giới hạn UX/tooling

- Skill orchestrate ở cả `.codex/skills` và `.agents/skills` là junction hỏng, không đọc được SKILL.md; đã kiểm tra lại. Tiếp tục một writer theo chỉ định trực tiếp của người dùng.
- XIAS canonical `D:/Livento Project/LIVENTO/_agent-skills/vendor/ux-ui-agent-skills/AGENTS.md` không tồn tại. Wrapper xias-ui-architecture đã đọc; gate canonical chưa chạy.
- Đã đọc vibe-coding-advisor, uxui-evaluator, interface-auditor; UXUI_API_KEY không có, không chạy flow-checker/API, không có score/contrast/a11y conformance claim.
- Chỉ xem một PNG cache story ở 22s, không dùng ảnh tĩnh làm bằng chứng playback/chuyển động. Cần xem video thực tế, kiểm tra typography và loop khi tiếp tục.

## Bước tiếp theo khi quyền ghi Git được cấp đúng phạm vi

1. Đọc checkpoint này và git status. Không khởi chạy lại render: tất cả output đã tồn tại và giải mã PASS.
2. Commit riêng renderer + verify-files + manifest + public film output bằng thông điệp dự kiến `fix(site): resume cached hero renders and seal decoded film exports`.
3. Từ `apps/site`: `node tools/film/sync-contract.mjs`; chạy contract tests và Homepage tests, typecheck không incremental, lint; sửa lỗi dựa trên kết quả rồi Next build.
4. Chạy Site và `verify-homepage.mjs` tuần tự sau build; kiểm tra desktop/mobile, reduced motion/Save-Data, browser playback, ảnh/video thực, payload và UI. Script browser hiện dùng Playwright cục bộ có sẵn vì MCP Playwright không được cung cấp ở lượt này.
5. Commit mốc integration đã test. Cập nhật parent progress/handoff qua coordinator có quyền ghi phù hợp. Không merge/rebase/push Studio hoặc API; chuẩn bị kế hoạch tích hợp và Avatar UX sau khi film được nghiệm thu.

## Tiếp tục 2026-11-24 — contract độc lập, chưa nghiệm thu phim

- Nhánh `feat/homepage-film-20261123`, HEAD `24c3dcdf44d0055ea9256d050e76582ee90e60f8` lúc bắt đầu; worktree sạch. Không sửa Studio/API hoặc thư mục ngoài worktree.
- Đã chạy `node tools/film/sync-contract.mjs`: tạo `packages/contracts/src/filmManifest.ts` từ manifest đã có; sửa chú thích trong `apps/site/tools/film/film.js` tránh kiểm thử xác định thời gian bắt nhầm tên API trong chú thích.
- `node --test packages/contracts/tests/*.test.ts`: 95/95 pass. Site `node --test --test-isolation=none tests/*.test.ts tests/*.test.mjs`: 59/59 pass sau sửa chú thích (lần đầu 58/59). Site `node node_modules/typescript/bin/tsc --noEmit --incremental false`: pass. Site `node node_modules/next/dist/bin/next build`: pass. `npm test` lần đầu có thêm cảnh báo quyền truy cập npm prefix; chạy trực tiếp Node như trên.
- Nguồn dùng footage presenter theo frame và UI có tương tác; sản phẩm là ảnh tĩnh, mở đầu chưa mô tả rõ thử thách người bán. Chưa xem các đoạn chuyển động liên tục, chưa đánh giá landscape/portrait/hero trong browser; không có bằng chứng nghiệm thu cinematic. Tám video vẫn là bản kỹ thuật, chưa được chấp nhận. Đã lưu mẫu trích 19–22 giây (cắt theo keyframe, cần kiểm tra thời điểm thực tế) tại `apps/site/tools/film/.cache/motion-sample-story-landscape-19s.mp4`; chưa xem mẫu. Chưa thực hiện nâng cấp chuyển động hoặc render mới.
- `git add -- packages/contracts/src/filmManifest.ts apps/site/tools/film/film.js` thất bại: `fatal: Unable to create 'D:/Livento Project/LIVENTO/_LIVE_MAIN_20261123/Livento-Web/.git/worktrees/Livento-Web-film/index.lock': Permission denied`. Metadata nằm ngoài writable root; đã dừng thao tác ghi Git, không commit/push. Các thay đổi được giữ nguyên; coordinator cần kiểm tra và commit.
- Skill orchestrate không đọc được tại đường dẫn đã kiểm tra; XIAS canonical AGENTS.md không tồn tại. Không chạy visual/browser, kiểm tra reduced-motion/Save-Data thực tế hoặc flow API trong lượt này. Bước tiếp: xem liên tục các đoạn landscape, portrait, hero; thiết kế và thử nghiệm nâng cấp chuyển động thực chất, kiểm tra browser/fallback, sau đó mới xét cổng chất lượng. Không tuyên bố cinematic acceptance từ metadata hoặc unit test.

## Tiếp tục 2026-11-24 — kiểm tra phát browser

- Vào worktree đúng nhánh `feat/homepage-film-20261123`, HEAD `20fb92db1ab8ac4fedb5af09bdd906ad8258816f`, trạng thái sạch. Không sửa Studio/API hay render lại video.
- Chạy Site build có sẵn bằng `next start -p 4180`; Next cảnh báo cấu hình standalone nên phép thử này chỉ chứng minh đường chạy cục bộ đã dùng, không chứng minh deployment standalone.
- Chạy `verify-homepage.mjs` bằng Chromium của Playwright dự án: desktop 1440×900 và mobile 390×844 đều phát hero/story WebM, thời gian tăng khoảng 2,5 giây, đúng hướng, muted, aria-hidden, không overflow. Reduced motion và Save-Data desktop: 2 poster, 0 video và 0 request MP4/WebM. Báo cáo và ảnh trong `.cache/browser-check/` (git-ignored).
- Chạy bản sao script chỉ đổi viewport mobile thành 375×812 và viewport fallback thành 375×812: hero/story portrait tiến khoảng 2,5 giây, 80/81 decoded frames, 0 dropped trong khoảng đo, không overflow; reduced motion và Save-Data đều 2 poster, 0 video và 0 request video. Nhãn fallback trong JSON vẫn ghi desktop do chỉ đổi viewport. Desktop lần thứ hai có 3 dropped frames ở story; mẫu ngắn này không phải benchmark hiệu năng. Báo cáo `.cache/browser-check-375/` (git-ignored).
- Các số lượng frame và thời gian chứng minh playback ngắn, không chứng minh chất lượng chuyển động, loop seam trực quan, hoặc toàn bộ bộ phim. Chưa xem các đoạn liên tục theo timecode ở cả hai hướng và hero; chưa có phê bình nghệ thuật hoặc nghiệm thu. Chưa sửa nguồn, chưa render mẫu cải tiến, chưa chạy lại tests/build vì không đổi mã. Các xuất phẩm hiện tại vẫn chưa được chấp nhận về nghệ thuật.
- Playwright MCP và XIAS canonical AGENTS.md không có trong phiên; orchestrate SKILL.md không truy cập được như checkpoint trước. UXUI enriched/flow API không chạy. Cần tiếp tục xem chuyển động liên tục và thực hiện cải tiến nguồn có kiểm chứng nếu cần, sau đó render đoạn ngắn, chạy các gate bị ảnh hưởng; không suy diễn chất lượng từ poster hoặc thống kê decode.

## 2026-11-24 — Claude: phê bình chuyển động + nâng cấp cảnh sản phẩm 3D (chưa nghiệm thu)

Nguồn xem: các khung liên tục 2 fps trích từ `livento-film-story-landscape.mp4` (contact sheet, không phải xem video thời gian thực; không nghe/không đánh giá nhịp). Kết luận chỉ dựa trên các khung này và mã nguồn `film.js`.

### Phê bình theo timecode (bản story hiện có)

| Timecode  | Nhận xét                                                                                                                  | Kết                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| 0.0–3.6   | Logo + chữ động, không có cảnh người bán/thử thách; mở đầu chưa kể vấn đề                                                 | FAIL (nội dung)          |
| 3.6–8.6   | Bảng UI 3 hàng, ảnh sản phẩm là JPG tĩnh trong khung; chỉ trượt vào + dấu ✓. Chuyển động duy nhất của camera là zoom 1.8% | FAIL – yếu nhất          |
| 8.6–13.6  | Gõ chữ + nhấn nút "Duyệt"; UI chuyển động thật nhưng phẳng, chủ thể = chữ                                                 | TRUNG BÌNH               |
| 13.6–18.6 | Người dẫn Trúc Ly là footage thật chuyển động; khung điện thoại lắp từng lớp                                              | PASS tương đối           |
| 18.6–25.4 | Bình luận chạy, mã chốt; footage người dẫn tiếp tục; layout dày                                                           | TRUNG BÌNH               |
| 25.4–33   | Lợi ích + CTA: kinetic typography, không có chủ thể vật lý                                                                | TRUNG BÌNH/FAIL điện ảnh |

### Nâng cấp đã làm: cảnh 3.7–8.7 (sản phẩm)

- `tools/film/product3d.js` (mới): chai serum dựng bằng lathe mesh (72 phân đoạn, ~1.3k mặt), shading Blinn-Phong + phản xạ môi trường softbox, bóng đổ tiếp xúc và phản chiếu sàn, painter's algorithm trên Canvas 2D; thuần hàm của `t`, không dùng đồng hồ/ngẫu nhiên.
- Ba dòng thời gian độc lập: (1) vật thể tự xoay + lắc nhẹ, bóp bầu dropper hai lần (hình học đổi thật) và giọt rơi; (2) camera orbit ~77° + dolly 15.5→10.8 + crane; (3) hai đèn key/rim quay riêng.
- `film.html/css/js`: canvas `#prod3d` ở trên bảng sản phẩm; bảng danh sách thu 0.72 và hạ xuống dưới. Hero cut không đổi.
- `tools/film/preview-segment.mjs` (mới): render đoạn ngắn vào `.cache/segments/` (git-ignored), không chạm video/manifest/contract. `render.mjs --preview` vẫn dùng cho ảnh tĩnh.
- Test mới `apps/site/tests/filmProduct3d.test.ts` (5 test): xác định; camera khóa vẫn có chuyển động vật thể (màu mặt đổi >40%, bán kính bầu co, giọt rơi >20px); chủ thể khóa vẫn có dolly (>25% kích thước); đèn một mình đổi shading; ≥27/30 cặp khung 30fps khác nhau.

### Đã chạy

- Contract 95/95, Site `node --test` 64/64 (59 + 5 mới), `tsc --noEmit` pass. Không chạy Next build (không đổi mã app/Next; tools/film nằm ngoài bundle).
- Preview 4.2–8.4 s landscape: 126 khung, `.cache/segments/product3d-landscape-4.2s-8.4s.mp4` (~1.1 MB). Đã xem 8 khung đại diện cách đều 16 khung: dolly vào, đổi hướng, bóp bầu, giọt, sáng tối đổi — xác nhận có chuyển động. Chưa xem phát thời gian thực. Chưa render portrait preview (layout portrait đã đặt nhưng chưa xem).

### QUAN TRỌNG

- Chín MP4/WebM trong `public/assets/livento/film/` và manifest KHÔNG đổi: chưa re-render nên các tệp đó KHÔNG chứa nâng cấp. Muốn có phải chạy `render.mjs` + `verify-files.mjs` + `sync-contract.mjs`.
- Chưa dùng credit nào, không gọi dịch vụ ngoài.

### Điểm yếu điện ảnh còn lại

- Chai chỉ là mô hình stylized: nhãn trắng phẳng, không chữ/texture, mặt kính faceted nhẹ, không khúc xạ thật; chưa phải ảnh sản phẩm thương hiệu. Giọt rơi nằm trong cổ chai (ước lệ).
- Cảnh đầu (người bán/thử thách) chưa có; 8.6–13.6 và 25–33 s vẫn UI/typography phẳng; chỉ một sản phẩm 3D (bộ dưỡng da); áo/tai nghe vẫn ảnh tĩnh trong danh sách.
- Không có âm thanh; chưa có chuyển cảnh sản phẩm→script có chuyển động liên tục.
- Bước tiếp: portrait preview, thêm hai mô hình (áo/tai nghe) hoặc chuyển Three.js, nhãn có chữ, rồi mới re-render đầy đủ. Runway/Topview/HeyGen chỉ cân nhắc sau khi xác minh số dư.
