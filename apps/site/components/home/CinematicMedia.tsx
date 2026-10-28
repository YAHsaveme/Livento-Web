"use client";

import { findLiventoCinematicMedia } from "@livento/web-contract/visual-media";
import { useEffect, useRef, useState } from "react";
import { CspImage } from "@/components/CspImage";

type CinematicMediaProps = {
  mediaId: "hero-cinematic" | "product-studio-cinematic";
  className?: string;
};

type NavigatorWithConnection = Navigator & {
  connection?: { readonly saveData?: boolean };
};

export function CinematicMedia({ mediaId, className = "" }: CinematicMediaProps) {
  const media = findLiventoCinematicMedia(mediaId);
  if (!media) throw new Error(`Không tìm thấy cinematic media LIVENTO: ${mediaId}`);

  const root = useRef<HTMLDivElement>(null);
  const [capable, setCapable] = useState(false);
  const [visible, setVisible] = useState(media.loading === "desktop-progressive");

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as NavigatorWithConnection).connection;
    const syncCapability = () =>
      setCapable(desktop.matches && !reduced.matches && !connection?.saveData);

    syncCapability();
    desktop.addEventListener("change", syncCapability);
    reduced.addEventListener("change", syncCapability);

    return () => {
      desktop.removeEventListener("change", syncCapability);
      reduced.removeEventListener("change", syncCapability);
    };
  }, []);

  useEffect(() => {
    if (media.loading !== "below-fold-intersection" || !root.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry?.isIntersecting ?? false),
      { rootMargin: "240px 0px", threshold: 0.08 },
    );
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [media.loading]);

  const shouldPlay = capable && visible;
  const isHero = media.id === "hero-cinematic";

  return (
    <div ref={root} className={`cinematic-media ${className}`.trim()} data-media-id={media.id}>
      <CspImage
        className="cinematic-media__poster"
        src={media.poster}
        alt={
          isHero
            ? "Không gian livestream AI LIVENTO với người dẫn và sản phẩm minh họa"
            : "Không gian sản phẩm và Studio LIVENTO minh họa"
        }
        width={media.width}
        height={media.height}
        sizes="100vw"
        loading={isHero ? "eager" : "lazy"}
        fetchPriority={isHero ? "high" : "auto"}
      />
      {shouldPlay ? (
        <video
          className="cinematic-media__video"
          autoPlay={media.autoPlay}
          muted={media.muted}
          loop={media.loop}
          playsInline={media.playsInline}
          preload="none"
          poster={media.poster}
          aria-hidden="true"
          tabIndex={-1}
        >
          <source src={media.src} type="video/mp4" />
        </video>
      ) : null}
    </div>
  );
}
