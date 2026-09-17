import { useEffect, useRef, useState } from "react";
import { ExternalLink, FileVideo } from "lucide-react";
import { api } from "../../api";
import { ApiError } from "../../api/errors";
import { displayVideoCount, safeTikTokURL } from "./display-rules";
import type { TikTokVideo } from "./types";

type Props = {
  tenantID: string;
  connectionID: string;
  canRead: boolean;
  canAuthorize: boolean;
  authorizing: boolean;
  onAuthorize: () => void;
};
export function TikTokVideoLibrary({
  tenantID,
  connectionID,
  canRead,
  canAuthorize,
  authorizing,
  onAuthorize,
}: Props) {
  const [open, setOpen] = useState(false);
  const [videos, setVideos] = useState<TikTokVideo[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [scopeMissing, setScopeMissing] = useState(false);
  const [version, setVersion] = useState(0);
  const active = useRef(true);
  const inFlight = useRef(false);
  const requestVersion = useRef(0);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      requestVersion.current++;
    };
  }, []);
  function report(cause: unknown) {
    if (!active.current) return;
    if (cause instanceof ApiError && cause.code === "TIKTOK_VIDEO_LIST_SCOPE_REQUIRED") {
      setScopeMissing(true);
      setVideos([]);
      setCursor(undefined);
      setLoaded(false);
      setError("Quyền xem video đã thay đổi. Hãy cấp lại quyền để tiếp tục.");
    } else if (cause instanceof ApiError && cause.code === "TIKTOK_RATE_LIMITED")
      setError("TikTok đang giới hạn lượt đọc. Hãy thử lại sau.");
    else setError("Chưa tải được video từ TikTok. Hãy thử lại.");
  }
  useEffect(() => {
    if (!open || !canRead) return;
    let current = true;
    const request = ++requestVersion.current;
    async function load() {
      inFlight.current = true;
      setBusy(true);
      setError("");
      try {
        const page = await api.listTikTokVideos(tenantID, connectionID);
        if (current && request === requestVersion.current) {
          setVideos(page.videos);
          setCursor(page.has_more ? page.cursor : undefined);
          setLoaded(true);
          setScopeMissing(false);
        }
      } catch (cause) {
        if (current && request === requestVersion.current) report(cause);
      } finally {
        if (current && request === requestVersion.current) {
          inFlight.current = false;
          setBusy(false);
        }
      }
    }
    void load();
    return () => {
      current = false;
      requestVersion.current++;
      inFlight.current = false;
    };
  }, [tenantID, connectionID, open, canRead, version]);
  async function more() {
    if (!cursor || inFlight.current) return;
    inFlight.current = true;
    const request = ++requestVersion.current;
    setBusy(true);
    setError("");
    try {
      const page = await api.listTikTokVideos(tenantID, connectionID, cursor);
      if (active.current && request === requestVersion.current) {
        setVideos((old) => [...old, ...page.videos.filter((v) => !old.some((x) => x.id === v.id))]);
        setCursor(page.has_more ? page.cursor : undefined);
      }
    } catch (cause) {
      if (request === requestVersion.current) report(cause);
    } finally {
      if (active.current && request === requestVersion.current) {
        inFlight.current = false;
        setBusy(false);
      }
    }
  }
  async function refresh(video: TikTokVideo) {
    if (inFlight.current) return;
    inFlight.current = true;
    const request = ++requestVersion.current;
    setBusy(true);
    setError("");
    try {
      const page = await api.queryTikTokVideos(tenantID, connectionID, [video.id]);
      if (active.current && request === requestVersion.current) {
        const fresh = page.videos.find((v) => v.id === video.id);
        setVideos((old) =>
          fresh
            ? old.map((v) => (v.id === video.id ? fresh : v))
            : old.filter((v) => v.id !== video.id),
        );
        if (!fresh)
          setError(
            "Video này không còn được TikTok trả về. Có thể quyền xem hoặc trạng thái video đã thay đổi.",
          );
      }
    } catch (cause) {
      if (request === requestVersion.current) report(cause);
    } finally {
      if (active.current && request === requestVersion.current) {
        inFlight.current = false;
        setBusy(false);
      }
    }
  }
  return (
    <details
      className="tiktok-video-library"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>Video công khai trên TikTok</summary>
      {open && (
        <div className="tiktok-video-library__body">
          <p>
            Video công khai của tài khoản này, kể cả video đăng ngoài Livento. Số liệu do TikTok
            cung cấp tại thời điểm tải.
          </p>
          {!canRead || scopeMissing ? (
            <div>
              <p>
                Cần cấp quyền xem video công khai. Quyền này không cho phép Livento tự đăng video.
              </p>
              {canAuthorize ? (
                <button
                  type="button"
                  className="action-button secondary"
                  disabled={authorizing}
                  onClick={onAuthorize}
                >
                  {authorizing ? "Đang mở TikTok…" : "Cấp quyền xem video"}
                </button>
              ) : (
                <p>Chủ doanh nghiệp hoặc quản trị viên có thể cấp quyền cho tài khoản này.</p>
              )}
            </div>
          ) : (
            <>
              <button
                type="button"
                className="action-button secondary"
                disabled={busy}
                onClick={() => setVersion((v) => v + 1)}
              >
                Tải lại danh sách video
              </button>
              {loaded && videos.length === 0 && !error && !busy && (
                <p>Chưa có video công khai được TikTok trả về.</p>
              )}
              <ul>
                {videos.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    busy={busy}
                    onRefresh={() => void refresh(video)}
                  />
                ))}
              </ul>
              {cursor && (
                <button
                  type="button"
                  className="action-button secondary"
                  disabled={busy}
                  onClick={() => void more()}
                >
                  Xem video trước đó
                </button>
              )}
            </>
          )}
          {busy && <p role="status">Đang tải video từ TikTok…</p>}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </details>
  );
}
function VideoCard({
  video,
  busy,
  onRefresh,
}: {
  video: TikTokVideo;
  busy: boolean;
  onRefresh: () => void;
}) {
  const [coverFailed, setCoverFailed] = useState(false);
  const cover = safeTikTokURL(video.cover_image_url, "cover");
  const share = safeTikTokURL(video.share_url, "share");
  useEffect(() => setCoverFailed(false), [cover]);
  return (
    <li className="tiktok-video-library__card">
      {cover && !coverFailed ? (
        <img
          className="tiktok-video-library__cover"
          src={cover}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setCoverFailed(true)}
        />
      ) : (
        <div className="tiktok-video-library__cover" aria-label="Không có ảnh bìa">
          <FileVideo aria-hidden="true" />
        </div>
      )}
      <div className="tiktok-video-library__info">
        <strong>{video.title || video.video_description || "Video không có tiêu đề"}</strong>
        {video.video_description && video.video_description !== video.title && (
          <p>{video.video_description}</p>
        )}
        <p>
          {video.create_time > 0
            ? new Date(video.create_time * 1000).toLocaleString("vi-VN")
            : "Chưa có ngày đăng"}{" "}
          · {video.duration} giây
        </p>
        {video.is_aigc && <p>TikTok đánh dấu nội dung tạo bằng AI</p>}
        <dl>
          {(
            [
              ["Lượt xem", video.view_count],
              ["Lượt thích", video.like_count],
              ["Bình luận", video.comment_count],
              ["Chia sẻ", video.share_count],
            ] as const
          ).map(([label, value]) => (
            <div
              key={label}
              className={
                value && value.length > 12 ? "tiktok-video-library__wide-count" : undefined
              }
            >
              <dt>{label}</dt>
              <dd>{displayVideoCount(value)}</dd>
            </div>
          ))}
        </dl>
        <div className="tiktok-video-library__actions">
          {share && (
            <a
              className="action-button secondary"
              href={share}
              target="_blank"
              rel="noopener noreferrer"
            >
              Xem trên TikTok <ExternalLink size={16} aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            className="action-button secondary"
            disabled={busy}
            onClick={onRefresh}
          >
            Cập nhật video
          </button>
        </div>
      </div>
    </li>
  );
}
