"use client";

import { getImageProps } from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  DEMO_SAAS_HEIGHT,
  DEMO_SAAS_POSTER,
  DEMO_SAAS_STORY_EVENT,
  DEMO_SAAS_VIDEO,
  DEMO_SAAS_WIDTH,
} from "./demoSaasAssets";

type Props = {
  mode: "hero" | "story";
  /** False when this deployment does not ship the DEMO SAAS files; shows a non-video placeholder. */
  available: boolean;
  className?: string;
};

type NavigatorWithConnection = Navigator & { connection?: { readonly saveData?: boolean } };

function heroPosterProps() {
  return getImageProps({
    src: DEMO_SAAS_POSTER,
    alt: "",
    width: DEMO_SAAS_WIDTH,
    height: DEMO_SAAS_HEIGHT,
    sizes: "100vw",
    quality: 75,
    loading: "eager",
    fetchPriority: "high",
  }).props;
}

/**
 * The only Homepage film: the user-supplied DEMO SAAS.mp4. One MP4 feeds the muted hero loop and
 * the full-length story player. There is no other film to fall back to; when the files are not
 * deployed a still placeholder is rendered and no <video> exists.
 */
export function DemoSaasMedia({ mode, available, className = "" }: Props) {
  const base = `cinematic-media cinematic-media--demo ${className}`.trim();

  if (!available) {
    return (
      <div className={`${base} cinematic-media--unavailable`} data-film="demo-saas-unavailable">
        {mode === "story" ? <p>Phim DEMO SAAS đang được cập nhật.</p> : null}
      </div>
    );
  }
  return mode === "hero" ? <HeroLoop className={base} /> : <StoryPlayer className={base} />;
}

function HeroLoop({ className }: { className: string }) {
  const root = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const [allowed, setAllowed] = useState(false);
  const [idle, setIdle] = useState(false);
  const [visible, setVisible] = useState(false);
  const [storyPlaying, setStoryPlaying] = useState(false);
  const [armed, setArmed] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    // Autoplay only when the visitor has not asked for less motion or less data.
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lessData = window.matchMedia("(prefers-reduced-data: reduce)");
    const connection = (navigator as NavigatorWithConnection).connection;
    const sync = () => setAllowed(!reduced.matches && !lessData.matches && !connection?.saveData);
    sync();
    reduced.addEventListener("change", sync);
    lessData.addEventListener("change", sync);

    const observer = new IntersectionObserver(
      ([entry]) => setVisible(Boolean(entry?.isIntersecting)),
      { threshold: 0.08 },
    );
    if (root.current) observer.observe(root.current);

    // Wait until the page is idle so the poster owns LCP and the 12 MB file never competes with it.
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    let handle = 0;
    const schedule = () => {
      handle = idleWindow.requestIdleCallback
        ? idleWindow.requestIdleCallback(() => setIdle(true), { timeout: 2500 })
        : window.setTimeout(() => setIdle(true), 1200);
    };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });

    const onStory = (event: Event) =>
      setStoryPlaying(Boolean((event as CustomEvent<{ playing: boolean }>).detail?.playing));
    window.addEventListener(DEMO_SAAS_STORY_EVENT, onStory);

    return () => {
      reduced.removeEventListener("change", sync);
      lessData.removeEventListener("change", sync);
      observer.disconnect();
      window.removeEventListener("load", schedule);
      window.removeEventListener(DEMO_SAAS_STORY_EVENT, onStory);
      idleWindow.cancelIdleCallback?.(handle);
      window.clearTimeout(handle);
    };
  }, []);

  // Once the loop has been allowed to start it stays mounted; it only pauses while hidden.
  if (allowed && idle && visible && !armed) setArmed(true);

  const shouldPlay = armed && allowed && visible && !storyPlaying;
  useEffect(() => {
    // Off-screen, backgrounded or superseded by the story player: stop decoding.
    const node = player.current;
    if (!node) return;
    const sync = () => {
      if (shouldPlay && !document.hidden) void node.play().catch(() => undefined);
      else node.pause();
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [shouldPlay, armed, allowed]);

  const poster = heroPosterProps();
  return (
    <div
      ref={root}
      className={className}
      data-film="user-supplied-demo-saas"
      data-media-mode="hero"
      data-playing={playing}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- getImageProps keeps optimization without the CSP-forbidden inline style. */}
      <img {...poster} alt="" className="cinematic-media__poster" style={undefined} />
      {armed && allowed ? (
        <video
          ref={player}
          className="cinematic-media__video cinematic-media__video--demo"
          muted
          loop
          playsInline
          preload="auto"
          width={DEMO_SAAS_WIDTH}
          height={DEMO_SAAS_HEIGHT}
          aria-hidden="true"
          tabIndex={-1}
          disablePictureInPicture
          disableRemotePlayback
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        >
          <source src={DEMO_SAAS_VIDEO} type="video/mp4" />
        </video>
      ) : null}
    </div>
  );
}

function StoryPlayer({ className }: { className: string }) {
  const player = useRef<HTMLVideoElement>(null);
  // False on the server and during hydration, true afterwards: native controls until JS takes over.
  const enhanced = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const [started, setStarted] = useState(false);

  const announce = (playing: boolean) =>
    window.dispatchEvent(new CustomEvent(DEMO_SAAS_STORY_EVENT, { detail: { playing } }));

  const start = () => {
    const node = player.current;
    if (!node) return;
    setStarted(true);
    node.muted = false;
    node.volume = 1;
    node.currentTime = 0;
    void node.play().catch(() => undefined);
    node.focus();
  };

  return (
    <div className={className} data-film="user-supplied-demo-saas" data-media-mode="story">
      <video
        ref={player}
        className="cinematic-media__video cinematic-media__video--demo cinematic-media__video--story"
        controls={!enhanced || started}
        playsInline
        preload="none"
        width={DEMO_SAAS_WIDTH}
        height={DEMO_SAAS_HEIGHT}
        poster={DEMO_SAAS_POSTER}
        aria-label="Phim giới thiệu DEMO SAAS của LIVENTO, dài khoảng 54 giây, có âm thanh"
        onPlay={() => announce(true)}
        onPause={() => announce(false)}
        onEnded={() => announce(false)}
      >
        <source src={DEMO_SAAS_VIDEO} type="video/mp4" />
        Trình duyệt của bạn không hỗ trợ phát video MP4.
      </video>
      {enhanced && !started ? (
        <button type="button" className="demo-saas-play" onClick={start}>
          <span className="demo-saas-play__icon" aria-hidden="true" />
          <span>Xem toàn bộ phim</span>
          <small>Có âm thanh · khoảng 54 giây</small>
        </button>
      ) : null}
    </div>
  );
}
