"use client";

import { getImageProps } from "next/image";
import { useEffect, useRef, useState } from "react";

type Props = {
  mode: "hero" | "story";
  className?: string;
};

// This is the user-supplied DEMO SAAS.mp4, NOT a generated slideshow.
// The original 53.754-second film retains its audio. Homepage background plays muted;
// the story player exposes native controls so viewers can choose to hear that audio.
const VIDEO = "/assets/livento/film/livento-demo-saas-homepage.mp4";
const POSTER = "/assets/livento/film/livento-demo-saas-poster.webp";

export function DemoSaasMedia({ mode, className = "" }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const [allowed, setAllowed] = useState(false);
  const [visible, setVisible] = useState(false);
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    if (mode !== "hero") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const navigatorWithConnection = navigator as Navigator & {
      connection?: { saveData?: boolean };
    };
    const sync = () => setAllowed(!motion.matches && !navigatorWithConnection.connection?.saveData);
    sync();
    motion.addEventListener("change", sync);

    const observer = new IntersectionObserver(
      ([entry]) => setVisible(Boolean(entry?.isIntersecting)),
      { threshold: 0.08 },
    );
    if (root.current) observer.observe(root.current);

    const timer = window.setTimeout(() => setIdle(true), 1100);
    return () => {
      window.clearTimeout(timer);
      motion.removeEventListener("change", sync);
      observer.disconnect();
    };
  }, [mode]);

  useEffect(() => {
    if (mode !== "hero" || !player.current) return;
    if (allowed && visible) void player.current.play().catch(() => undefined);
    else player.current.pause();
  }, [mode, allowed, visible, idle]);

  const poster = getImageProps({
    src: POSTER,
    alt: "",
    width: 1280,
    height: 720,
    sizes: "100vw",
    quality: 85,
    loading: mode === "hero" ? "eager" : "lazy",
    fetchPriority: mode === "hero" ? "high" : "auto",
  }).props;

  return (
    <div
      ref={root}
      className={`cinematic-media cinematic-media--demo ${className}`.trim()}
      data-film="user-supplied-demo-saas"
      data-media-mode={mode}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- getImageProps uses Next's image optimizer. */}
      <img {...poster} alt="" className="cinematic-media__poster" style={undefined} />
      {mode === "hero" ? (
        allowed && idle && visible ? (
          <video
            ref={player}
            className="cinematic-media__video cinematic-media__video--demo"
            autoPlay
            muted
            loop
            playsInline
            preload="none"
            aria-hidden="true"
            tabIndex={-1}
            disablePictureInPicture
            disableRemotePlayback
          >
            <source src={VIDEO} type="video/mp4" />
          </video>
        ) : null
      ) : (
        <video
          className="cinematic-media__video cinematic-media__video--demo"
          controls
          playsInline
          preload="none"
          poster={POSTER}
          aria-label="Phim giới thiệu DEMO SAAS của LIVENTO, có âm thanh"
        >
          <source src={VIDEO} type="video/mp4" />
          Trình duyệt của bạn không hỗ trợ phát video MP4.
        </video>
      )}
    </div>
  );
}
