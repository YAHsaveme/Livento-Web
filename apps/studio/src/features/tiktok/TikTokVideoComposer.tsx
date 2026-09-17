import { useEffect, useId, useState, type ReactNode } from "react";
import { FileVideo, RefreshCw, Send } from "lucide-react";
import { api } from "../../api";
import { ActionButton, EmptyState } from "../../components/common";
import type { Artifact } from "../../types";
import type { TikTokCreatorInfo, TikTokVideoDraft } from "./types";
import {
  initialVideoDraft,
  isFinalPostStatus,
  postStatusLabel,
  privacyLabels,
  videoPostProblem,
  videoPostRequest,
} from "./posting-rules";
import { useTikTokPublishing } from "./use-tiktok-publishing";

export function TikTokChoice({
  checked,
  disabled = false,
  onChange,
  children,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className={`tiktok-publishing__choice${disabled ? " is-disabled" : ""}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{children}</span>
    </label>
  );
}

export function TikTokVideoComposer({
  tenantID,
  connectionID,
  creator,
  canOperate,
}: {
  tenantID: string;
  connectionID: string;
  creator: TikTokCreatorInfo;
  canOperate: boolean;
}) {
  const [videos, setVideos] = useState<Artifact[]>([]);
  const [loading, setLoading] = useState(true);
  const [mediaError, setMediaError] = useState("");
  const [mediaVersion, setMediaVersion] = useState(0);
  const [videoID, setVideoID] = useState("");
  const [duration, setDuration] = useState<number | null>(null);
  const [draft, setDraft] = useState({ ...initialVideoDraft });
  const publishing = useTikTokPublishing(tenantID, connectionID, canOperate);
  const id = useId();
  const video = videos.find((item) => item.id === videoID);
  const locked = publishing.attempt !== null || !canOperate;
  const problem = videoPostProblem(draft, creator, video, tenantID, duration);
  function change<K extends keyof TikTokVideoDraft>(name: K, value: TikTokVideoDraft[K]) {
    setDraft((current) => ({
      ...current,
      [name]: value,
      consent: name === "consent" ? Boolean(value) : false,
    }));
  }
  useEffect(() => {
    let active = true;
    setLoading(true);
    setMediaError("");
    setVideoID("");
    setDuration(null);
    setDraft({ ...initialVideoDraft });
    api
      .listStudioMedia(tenantID)
      .then((items) => {
        if (active)
          setVideos(
            items.filter(
              (item) =>
                item.tenant_id === tenantID && item.type === "video" && item.status === "ready",
            ),
          );
      })
      .catch(() => {
        if (active) {
          setVideos([]);
          setMediaError("Không thể tải thư viện video. Hãy thử tải lại.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tenantID, mediaVersion]);

  if (publishing.attempt)
    return (
      <div className="tiktok-publishing__receipt" aria-live="polite">
        <strong>
          {publishing.attempt.phase === "sending"
            ? "Đang gửi yêu cầu đăng video"
            : publishing.attempt.phase === "uncertain"
              ? "Cần kiểm tra bài đăng trên TikTok"
              : publishing.status
                ? postStatusLabel(publishing.status.status)
                : "TikTok đã tiếp nhận yêu cầu"}
        </strong>
        <p>
          TikTok có thể cần vài phút để xử lý. Bài đăng sẽ hiển thị theo quyền riêng tư bạn đã chọn.
        </p>
        {publishing.error && <p role="alert">{publishing.error}</p>}
        {publishing.status?.fail_reason && (
          <p>
            Mã phản hồi TikTok: <code>{publishing.status.fail_reason}</code>
          </p>
        )}
        {publishing.attempt.publishID && (
          <details>
            <summary>Thông tin yêu cầu</summary>
            <p>
              Mã yêu cầu: <code>{publishing.attempt.publishID}</code>
            </p>
            {publishing.status?.publicaly_available_post_id?.map((postID) => (
              <p key={postID}>
                Mã bài đăng: <code>{postID}</code>
              </p>
            ))}
          </details>
        )}
        <div className="button-row">
          {publishing.attempt.publishID && (
            <ActionButton
              icon={RefreshCw}
              label="Kiểm tra trạng thái"
              busy={publishing.polling}
              onClick={publishing.checkStatus}
              variant="secondary"
            />
          )}
          {(publishing.attempt.phase === "uncertain" ||
            (publishing.status && isFinalPostStatus(publishing.status.status))) && (
            <ActionButton
              icon={FileVideo}
              label="Soạn video khác"
              onClick={() => {
                publishing.reset();
                setDraft({ ...initialVideoDraft });
                setVideoID("");
                setDuration(null);
              }}
              variant="secondary"
            />
          )}
        </div>
      </div>
    );

  return (
    <div className="tiktok-publishing__composer">
      <div className="tiktok-publishing__media">
        <label htmlFor={`${id}-video`}>Video trong thư viện</label>
        <select
          id={`${id}-video`}
          value={videoID}
          disabled={locked || loading}
          onChange={(event) => {
            setVideoID(event.target.value);
            setDuration(null);
            change("consent", false);
          }}
        >
          <option value="">{loading ? "Đang tải thư viện…" : "Chọn video để xem trước"}</option>
          {videos.map((item, index) => (
            <option key={item.id} value={item.id}>
              {String(item.metadata?.file_name || item.metadata?.name || `Video ${index + 1}`)}
            </option>
          ))}
        </select>
        {mediaError && <p role="alert">{mediaError}</p>}
        {!loading && videos.length === 0 && !mediaError && (
          <p>
            Thư viện chưa có video sẵn sàng. Hãy thêm video trong mục Tài sản rồi tải lại danh sách.
          </p>
        )}
        <ActionButton
          icon={RefreshCw}
          label="Tải lại thư viện"
          busy={loading}
          disabled={locked}
          onClick={() => setMediaVersion((value) => value + 1)}
          variant="secondary"
        />
        <div className="tiktok-publishing__preview">
          {video ? (
            <video
              key={video.url}
              controls
              playsInline
              preload="metadata"
              src={video.url}
              onLoadedMetadata={(event) => {
                setDuration(event.currentTarget.duration);
                setMediaError("");
              }}
              onError={() => {
                setDuration(null);
                setMediaError(
                  "Không tải được bản xem trước. Tải lại thư viện để lấy đường dẫn mới.",
                );
              }}
            />
          ) : (
            <EmptyState
              icon={FileVideo}
              title="Xem trước video"
              text="Video bạn chọn sẽ xuất hiện ở đây trước khi gửi sang TikTok."
            />
          )}
        </div>
        <p className="policy-copy">
          Giới hạn tài khoản: {creator.max_video_post_duration_sec} giây
          {duration !== null && Number.isFinite(duration)
            ? ` · Video đã chọn: ${Math.ceil(duration)} giây`
            : ""}
          .
        </p>
      </div>
      <form
        className="tiktok-publishing__form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!problem && video && !locked)
            void publishing.submit(videoPostRequest(draft, video.url));
        }}
      >
        <fieldset disabled={locked}>
          <legend>Nội dung bài đăng</legend>
          <label htmlFor={`${id}-title`}>Mô tả video</label>
          <textarea
            id={`${id}-title`}
            value={draft.title}
            maxLength={2200}
            onChange={(event) => change("title", event.target.value)}
            placeholder="Viết mô tả và hashtag phù hợp với video"
          />
          <small>{draft.title.length.toLocaleString("vi-VN")}/2.200</small>
          <label htmlFor={`${id}-privacy`}>Ai được xem bài đăng?</label>
          <select
            id={`${id}-privacy`}
            value={draft.privacy}
            onChange={(event) => change("privacy", event.target.value)}
          >
            <option value="">Chọn quyền riêng tư</option>
            {creator.privacy_level_options.map((value) => (
              <option
                key={value}
                value={value}
                disabled={value === "SELF_ONLY" && draft.commercial && draft.paidPartnership}
              >
                {privacyLabels[value] || value}
              </option>
            ))}
          </select>
          <div className="tiktok-publishing__choices">
            <TikTokChoice
              checked={draft.allowComment}
              disabled={creator.comment_disabled}
              onChange={(value) => change("allowComment", value)}
            >
              Cho phép bình luận{creator.comment_disabled ? " (tài khoản đã tắt)" : ""}
            </TikTokChoice>
            <TikTokChoice
              checked={draft.allowDuet}
              disabled={creator.duet_disabled}
              onChange={(value) => change("allowDuet", value)}
            >
              Cho phép Duet{creator.duet_disabled ? " (tài khoản đã tắt)" : ""}
            </TikTokChoice>
            <TikTokChoice
              checked={draft.allowStitch}
              disabled={creator.stitch_disabled}
              onChange={(value) => change("allowStitch", value)}
            >
              Cho phép Stitch{creator.stitch_disabled ? " (tài khoản đã tắt)" : ""}
            </TikTokChoice>
          </div>
          <TikTokChoice
            checked={draft.commercial}
            onChange={(value) => change("commercial", value)}
          >
            Video quảng bá thương hiệu, sản phẩm hoặc dịch vụ
          </TikTokChoice>
          {draft.commercial && (
            <div className="tiktok-publishing__disclosure">
              <TikTokChoice
                checked={draft.ownBrand}
                onChange={(value) => change("ownBrand", value)}
              >
                Thương hiệu của tôi
              </TikTokChoice>
              <TikTokChoice
                checked={draft.paidPartnership}
                disabled={draft.privacy === "SELF_ONLY"}
                onChange={(value) => change("paidPartnership", value)}
              >
                Thương hiệu đối tác / hợp tác trả phí
              </TikTokChoice>
              {draft.paidPartnership ? (
                <p>Video sẽ mang nhãn “Paid partnership” (hợp tác trả phí).</p>
              ) : draft.ownBrand ? (
                <p>Video sẽ mang nhãn “Promotional content” (nội dung quảng bá).</p>
              ) : (
                <p>Chọn ít nhất một hình thức quảng bá.</p>
              )}
              {draft.privacy === "SELF_ONLY" && (
                <p>Hợp tác trả phí yêu cầu đổi quyền riêng tư trước.</p>
              )}
            </div>
          )}
          <TikTokChoice
            checked={draft.aiGenerated}
            onChange={(value) => change("aiGenerated", value)}
          >
            Video có nội dung được tạo bằng AI
          </TikTokChoice>
          <div className="tiktok-publishing__consent">
            <TikTokChoice checked={draft.consent} onChange={(value) => change("consent", value)}>
              Tôi đã xem trước video và đồng ý gửi nội dung này lên tài khoản{" "}
              {creator.creator_nickname || creator.creator_username}.
            </TikTokChoice>
            <p>
              Khi đăng, bạn đồng ý với{" "}
              <a
                href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en"
                target="_blank"
                rel="noreferrer"
              >
                Xác nhận sử dụng âm nhạc của TikTok
              </a>
              {draft.commercial && draft.paidPartnership && (
                <>
                  {" "}
                  và{" "}
                  <a
                    href="https://www.tiktok.com/legal/page/global/bc-policy/en"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Chính sách nội dung định hướng thương hiệu
                  </a>
                </>
              )}
              .
            </p>
          </div>
        </fieldset>
        {publishing.error && <p role="alert">{publishing.error}</p>}
        {problem && (
          <p id={`${id}-problem`} className="policy-copy">
            {problem}
          </p>
        )}
        <button
          type="submit"
          className="action-button primary"
          disabled={Boolean(problem) || locked}
          aria-describedby={problem ? `${id}-problem` : undefined}
        >
          <Send size={16} />
          <span>Đăng video lên TikTok</span>
        </button>
        <p className="policy-copy">
          Sau khi gửi, TikTok sẽ xử lý video trước khi hiển thị trên hồ sơ.
        </p>
      </form>
    </div>
  );
}
