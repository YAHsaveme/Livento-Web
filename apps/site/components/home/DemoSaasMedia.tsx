"use client";

import { getImageProps } from "next/image";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  DEMO_SAAS_HEIGHT,
  DEMO_SAAS_POSTER,
  DEMO_SAAS_STORY_EVENT,
  DEMO_SAAS_VIDEO,
  DEMO_SAAS_WIDTH,
} from "./demoSaasAssets";
import { heroAutoplayAllowed, heroShouldPlay } from "./demoSaasPlayback";

type Props = {
  mode: "hero" | "story";
  /** False when this deployment does not ship the DEMO SAAS files; shows a non-video placeholder. */
  available: boolean;
  className?: string;
};

type NavigatorWithConnection = Navigator & {
  connection?: { readonly saveData?: boolean } & Partial<EventTarget>;
};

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
  const toggle = useRef<HTMLButtonElement>(null);
  const [allowed, setAllowed] = useState(false);
  const [idle, setIdle] = useState(false);
  const [visible, setVisible] = useState(false);
  const [storyPlaying, setStoryPlaying] = useState(false);
  const [armed, setArmed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [failed, setFailed] = useState(false);

  const focusHeading = useCallback(() => {
    if (document.activeElement === toggle.current) {
      document.getElementById("home-title")?.focus({ preventScroll: true });
    }
  }, []);

  const fail = useCallback(() => {
    focusHeading();
    player.current?.pause();
    setPlaying(false);
    setFailed(true);
  }, [focusHeading]);

  useEffect(() => {
    // Autoplay only when the visitor has not asked for less motion or less data.
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lessData = window.matchMedia("(prefers-reduced-data: reduce)");
    const connection = (navigator as NavigatorWithConnection).connection;
    const sync = () => {
      const autoplay = heroAutoplayAllowed({
        reducedMotion: reduced.matches,
        reducedData: lessData.matches,
        saveData: connection?.saveData,
      });
      if (!autoplay) {
        focusHeading();
        player.current?.pause();
        setPlaying(false);
      }
      setAllowed(autoplay);
    };
    sync();
    reduced.addEventListener("change", sync);
    lessData.addEventListener("change", sync);
    const canObserveConnection =
      typeof connection?.addEventListener === "function" &&
      typeof connection.removeEventListener === "function";
    if (canObserveConnection) connection.addEventListener?.("change", sync);

    const observer = new IntersectionObserver(
      ([entry]) => setVisible(Boolean(entry?.isIntersecting)),
      { threshold: 0.08 },
    );
    if (root.current) observer.observe(root.current);

    // Yield once after hydration so the eager poster owns LCP, then start: a visitor must see the film
    // move on first load, so this never waits for window "load" or a long idle window.
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const handle = idleWindow.requestIdleCallback
      ? idleWindow.requestIdleCallback(() => setIdle(true), { timeout: 400 })
      : window.setTimeout(() => setIdle(true), 250);

    const onStory = (event: Event) =>
      setStoryPlaying(Boolean((event as CustomEvent<{ playing: boolean }>).detail?.playing));
    window.addEventListener(DEMO_SAAS_STORY_EVENT, onStory);

    return () => {
      reduced.removeEventListener("change", sync);
      lessData.removeEventListener("change", sync);
      if (canObserveConnection) connection.removeEventListener?.("change", sync);
      observer.disconnect();
      window.removeEventListener(DEMO_SAAS_STORY_EVENT, onStory);
      idleWindow.cancelIdleCallback?.(handle);
      window.clearTimeout(handle);
    };
  }, [focusHeading]);

  // After the first eligible viewport entry, keep the loop ready while offscreen.
  if (allowed && idle && visible && !armed) setArmed(true);

  const hasLoop = armed && allowed && !failed;
  const resumeRequired = userPaused || autoplayBlocked;
  const shouldPlay = heroShouldPlay({
    armed,
    allowed,
    visible,
    storyPlaying,
    userPaused,
    autoplayBlocked,
    failed,
  });
  useEffect(() => {
    // Off-screen, backgrounded, paused by the visitor or superseded by the story player: stop decoding.
    const node = player.current;
    if (!node) return;
    let active = true;
    // React sets only the muted property; WebKit autoplay policy is most reliable with the
    // defaultMuted attribute present before play().
    node.defaultMuted = true;
    node.muted = true;
    const sync = () => {
      if (shouldPlay && !document.hidden) {
        void node.play().catch((error: unknown) => {
          // Autoplay refused by the browser: show "Phát" so one press starts it. An AbortError
          // (a pause() that interrupted this play()) is not a refusal.
          if (!active || player.current !== node || !(error instanceof DOMException)) return;
          if (error.name === "NotAllowedError") {
            setAutoplayBlocked(true);
          } else if (error.name === "NotSupportedError") {
            fail();
          }
        });
      } else {
        node.pause();
      }
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", sync);
    };
  }, [shouldPlay, hasLoop, fail]);

  const poster = heroPosterProps();
  return (
    <div
      ref={root}
      className={className}
      data-film="user-supplied-demo-saas"
      data-media-mode="hero"
      data-playing={hasLoop && playing}
      data-failed={failed || undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- getImageProps keeps optimization without the CSP-forbidden inline style. */}
      <img {...poster} alt="" className="cinematic-media__poster" style={undefined} />
      {hasLoop ? (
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
          onError={fail}
        >
          <source src={DEMO_SAAS_VIDEO} type="video/mp4" onError={fail} />
        </video>
      ) : null}
      {hasLoop ? (
        <button
          ref={toggle}
          type="button"
          className="hero-film-toggle"
          data-state={resumeRequired ? "paused" : "enabled"}
          onClick={() => {
            if (!resumeRequired) player.current?.pause();
            setUserPaused(!resumeRequired);
            setAutoplayBlocked(false);
          }}
        >
          <span className="hero-film-toggle__icon" aria-hidden="true" />
          {resumeRequired ? "Phát phim nền" : "Tạm dừng phim nền"}
        </button>
      ) : null}
    </div>
  );
}

function StoryPlayer({ className }: { className: string }) {
  const root = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  // False on the server and during hydration, true afterwards: native controls until JS takes over.
  const enhanced = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (restoreFocus.current) {
      restoreFocus.current = false;
      action.current?.focus({ preventScroll: true });
    }
  }, [failed]);

  const announce = (playing: boolean) =>
    window.dispatchEvent(new CustomEvent(DEMO_SAAS_STORY_EVENT, { detail: { playing } }));

  const fail = () => {
    restoreFocus.current = Boolean(root.current?.contains(document.activeElement));
    setFailed(true);
    setStarted(false);
    announce(false);
  };

  const retry = () => {
    // Leaving the error state mounts a fresh video and source.
    restoreFocus.current = true;
    setFailed(false);
  };

  if (failed) {
    return (
      <div
        ref={root}
        className={className}
        data-film="user-supplied-demo-saas"
        data-media-mode="story"
        data-failed="true"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- still frame of the same film, shown while the video cannot load. */}
        <img
          src={DEMO_SAAS_POSTER}
          alt=""
          width={DEMO_SAAS_WIDTH}
          height={DEMO_SAAS_HEIGHT}
          className="cinematic-media__poster"
        />
        <div className="demo-saas-error">
          <p role="alert">Không tải được phim DEMO SAAS. Kiểm tra kết nối mạng rồi thử lại.</p>
          <button ref={action} type="button" className="demo-saas-error__retry" onClick={retry}>
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const start = () => {
    const node = player.current;
    if (!node) return;
    setStarted(true);
    node.muted = false;
    node.volume = 1;
    node.currentTime = 0;
    void node.play().catch((error: unknown) => {
      if (player.current !== node) return;
      if (error instanceof DOMException && error.name === "NotSupportedError") fail();
      else announce(false);
    });
    node.focus();
  };

  return (
    <div
      ref={root}
      className={className}
      data-film="user-supplied-demo-saas"
      data-media-mode="story"
    >
      <video
        ref={player}
        className="cinematic-media__video cinematic-media__video--demo cinematic-media__video--story"
        controls={!enhanced || started}
        playsInline
        tabIndex={enhanced && !started ? -1 : undefined}
        preload="none"
        width={DEMO_SAAS_WIDTH}
        height={DEMO_SAAS_HEIGHT}
        poster={DEMO_SAAS_POSTER}
        aria-label="Phim giới thiệu DEMO SAAS của LIVENTO, dài khoảng 54 giây, có âm thanh"
        onPlaying={() => announce(true)}
        onPause={() => announce(false)}
        onEnded={() => announce(false)}
        onError={fail}
      >
        {/* A failed <source> fires its own error event, not the <video>'s. */}
        <source src={DEMO_SAAS_VIDEO} type="video/mp4" onError={fail} />
        Trình duyệt của bạn không hỗ trợ phát video MP4.
      </video>
      {enhanced && !started ? (
        <button ref={action} type="button" className="demo-saas-play" onClick={start}>
          <span className="demo-saas-play__icon" aria-hidden="true" />
          <span>Xem toàn bộ phim</span>
          <small>Có âm thanh · khoảng 54 giây</small>
        </button>
      ) : null}
    </div>
  );
}
