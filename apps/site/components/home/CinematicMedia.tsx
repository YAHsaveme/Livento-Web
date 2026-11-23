"use client";

import {
  findLiventoCinematicMedia,
  type LiventoFilmRendition,
} from "@livento/web-contract/visual-media";
import { getImageProps } from "next/image";
import { useEffect, useRef, useState } from "react";

type CinematicMediaProps = {
  mediaId: "hero-cinematic" | "product-studio-cinematic";
  className?: string;
};

type NavigatorWithConnection = Navigator & {
  connection?: { readonly saveData?: boolean };
};

type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
};

function posterProps(rendition: LiventoFilmRendition, alt: string, eager: boolean) {
  return getImageProps({
    src: rendition.poster,
    alt,
    width: rendition.width,
    height: rendition.height,
    sizes: "100vw",
    quality: 90,
    loading: eager ? "eager" : "lazy",
    fetchPriority: eager ? "high" : "auto",
  }).props;
}

/**
 * Poster first, film second. The poster is the real (LCP) image; the decorative film is mounted
 * only after the page is idle, while the media is on screen, with motion allowed and without
 * Save-Data. Phones get the portrait rendition, wider screens the landscape one, WebM before MP4.
 */
export function CinematicMedia({ mediaId, className = "" }: CinematicMediaProps) {
  const media = findLiventoCinematicMedia(mediaId);
  if (!media) throw new Error(`Không tìm thấy cinematic media LIVENTO: ${mediaId}`);

  const root = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [capable, setCapable] = useState(false);
  const [idle, setIdle] = useState(false);
  const [visible, setVisible] = useState(false);
  const [armed, setArmed] = useState(false);
  const [portrait, setPortrait] = useState(false);

  const [landscapeRendition, portraitRendition] = media.renditions;
  const isHero = media.id === "hero-cinematic";
  const alt = isHero
    ? "Phiên live minh họa: Người dẫn AI trên sân khấu dọc, bình luận chốt đơn và thẻ mã A12"
    : "Phim minh họa LIVENTO: chọn sản phẩm, duyệt kịch bản, dựng sân khấu và phát trên Facebook Live";

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const narrow = window.matchMedia(portraitRendition.media);
    const connection = (navigator as NavigatorWithConnection).connection;
    const sync = () => {
      setCapable(!reduced.matches && !connection?.saveData);
      setPortrait(narrow.matches);
    };
    sync();
    reduced.addEventListener("change", sync);
    narrow.addEventListener("change", sync);
    return () => {
      reduced.removeEventListener("change", sync);
      narrow.removeEventListener("change", sync);
    };
  }, [portraitRendition.media]);

  useEffect(() => {
    // Defer the film until the browser is idle after load so the poster owns LCP.
    const win = window as IdleWindow;
    let handle = 0;
    const schedule = () => {
      if (win.requestIdleCallback)
        handle = win.requestIdleCallback(() => setIdle(true), { timeout: 2500 });
      else handle = window.setTimeout(() => setIdle(true), 1200);
    };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });
    return () => {
      window.removeEventListener("load", schedule);
      if (win.cancelIdleCallback) win.cancelIdleCallback(handle);
      window.clearTimeout(handle);
    };
  }, []);

  useEffect(() => {
    if (!root.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry?.isIntersecting ?? false),
      {
        rootMargin: media.loading === "below-fold-intersection" ? "240px 0px" : "0px",
        threshold: 0.08,
      },
    );
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [media.loading]);

  const shouldPlay = armed || (capable && idle && visible);
  if (shouldPlay && !armed) setArmed(true);

  useEffect(() => {
    // Off-screen films stop decoding; returning to view resumes them.
    const node = video.current;
    if (!node) return;
    if (visible && capable) void node.play().catch(() => undefined);
    else node.pause();
  }, [visible, capable, armed, portrait]);

  const rendition = portrait ? portraitRendition : landscapeRendition;
  const desktopPoster = posterProps(landscapeRendition, alt, isHero);
  const mobilePoster = posterProps(portraitRendition, alt, isHero);

  return (
    <div
      ref={root}
      className={`cinematic-media ${className}`.trim()}
      data-media-id={media.id}
      data-film={media.kind}
    >
      <picture>
        <source
          media={portraitRendition.media}
          srcSet={mobilePoster.srcSet}
          sizes={mobilePoster.sizes}
          width={portraitRendition.width}
          height={portraitRendition.height}
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- getImageProps keeps optimization without the CSP-forbidden inline style. */}
        <img {...desktopPoster} alt={alt} className="cinematic-media__poster" style={undefined} />
      </picture>
      {shouldPlay && capable ? (
        <video
          key={rendition.orientation}
          ref={video}
          className="cinematic-media__video"
          autoPlay={media.autoPlay}
          muted={media.muted}
          loop={media.loop}
          playsInline={media.playsInline}
          preload="none"
          width={rendition.width}
          height={rendition.height}
          aria-hidden="true"
          tabIndex={-1}
          disablePictureInPicture
          disableRemotePlayback
        >
          {rendition.sources.map((source) => (
            <source key={source.src} src={source.src} type={source.type} />
          ))}
        </video>
      ) : null}
    </div>
  );
}
