import { Pause, Play, Radio } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import demoPoster from "../../../assets/vinh-tien-ai-presenter.jpg";
import demoVideo from "../../../assets/livento-hero-demo-loop.mp4";

type PlaybackIntent = "auto" | "manual" | "paused";

export function BroadcastDemoCard() {
  const cardRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [intent, setIntent] = useState<PlaybackIntent>("auto");
  const [playing, setPlaying] = useState(false);
  const [sourceEnabled, setSourceEnabled] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    const card = cardRef.current;
    if (!video || !card) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compactViewport = window.matchMedia("(max-width: 720px)");
    const connection = (
      navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
    ).connection;
    const constrainedNetwork = Boolean(
      connection?.saveData || connection?.effectiveType?.includes("2g"),
    );
    let visible = false;
    const syncPlayback = () => {
      const allowedByPreference =
        intent === "manual" ||
        (!reducedMotion.matches && !compactViewport.matches && !constrainedNetwork);
      const shouldPlay = visible && !document.hidden && intent !== "paused" && allowedByPreference;
      if (!shouldPlay) {
        video.pause();
        setPlaying(false);
        return;
      }
      if (!sourceEnabled) {
        setSourceEnabled(true);
        return;
      }
      void video
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting && entry.intersectionRatio > 0.35;
        syncPlayback();
      },
      { threshold: [0, 0.35, 0.8] },
    );
    const onVisibilityChange = () => syncPlayback();
    const onPreferenceChange = () => syncPlayback();

    observer.observe(card);
    document.addEventListener("visibilitychange", onVisibilityChange);
    reducedMotion.addEventListener("change", onPreferenceChange);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotion.removeEventListener("change", onPreferenceChange);
      video.pause();
    };
  }, [intent, sourceEnabled]);

  return (
    <article className="hero-demo-card" ref={cardRef} aria-label="Video demo Ng??i d?n AI Livento">
      <div className="hero-demo-viewport">
        <video
          ref={videoRef}
          muted
          loop
          playsInline
          preload={sourceEnabled ? "metadata" : "none"}
          poster={demoPoster}
          aria-label="Ng??i d?n AI giới thiệu nội dung dự án đã được duyệt"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        >
          {sourceEnabled && <source src={demoVideo} type="video/mp4" />}
        </video>
        <div className="hero-demo-signal">
          <span />
          <Radio size={13} /> DEMO Ng??i d?n AI
        </div>
        <button
          type="button"
          className="hero-demo-playback"
          onClick={() => setIntent(playing ? "paused" : "manual")}
          aria-label={playing ? "Tạm dừng video demo" : "Phát video demo"}
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
      </div>
      <div className="hero-demo-caption">
        <div>
          <span>Tín hiệu mẫu</span>
          <strong>Ng??i d?n AI trình bày nội dung đã duyệt</strong>
        </div>
        <small>Video minh họa trong môi trường vận hành Livento</small>
      </div>
    </article>
  );
}
