import { AudioLines, BookOpenCheck, Radio, UserRound } from "lucide-react";

/** Illustrative empty state, never presented as a running or connected session. */
export function PreparationPreview() {
  return (
    <figure className="preparation-preview">
      <header>
        <Radio size={18} aria-hidden="true" />
        <span>LIVENTO Studio</span>
        <small>Chưa phát</small>
      </header>
      <div className="preparation-stage">
        <img
          className="preparation-stage-mark lv-logo-mark"
          src="/brand/official/livento-logoAsset-3.svg"
          alt=""
          width="64"
          height="81"
        />
        <div className="preparation-stage-copy">
          <strong>Phiên live bắt đầu từ bạn.</strong>
          <p>Chọn Người dẫn AI, chuẩn bị nội dung rồi kiểm tra trước khi lên sóng.</p>
        </div>
      </div>
      <dl>
        <div>
          <dt>
            <UserRound size={17} aria-hidden="true" /> Người dẫn AI
          </dt>
          <dd>Một người dẫn mỗi phiên</dd>
        </div>
        <div>
          <dt>
            <AudioLines size={17} aria-hidden="true" /> Giọng nói
          </dt>
          <dd>Nghe thử trước khi chọn</dd>
        </div>
        <div>
          <dt>
            <BookOpenCheck size={17} aria-hidden="true" /> Kịch bản
          </dt>
          <dd>Kiểm tra từng phần</dd>
        </div>
      </dl>
      <figcaption>Giao diện minh họa. Chưa kết nối phiên thực tế.</figcaption>
    </figure>
  );
}
