import { useEffect, useRef, type RefObject } from "react";
import { createChromaRenderer, parseChromaConfig } from "../../chromaKey";

// LemonSlice sends the avatar on this solid green; the egress page removes it with the same key.
const AVATAR_KEY = "#04FB04";

// The live avatar as viewers see it: the LiveKit <video> (kept playing off-screen by the caller) drawn
// through the same chroma-key shader as the egress page, so the green screen is gone. The editor box
// around it keeps the avatar's aspect ratio, so the canvas simply fills it. Until the first keyed
// frame exists (or when WebGL is unavailable) the box shows its placeholder.
export function KeyedAvatar({ videoRef }: { videoRef: RefObject<HTMLVideoElement | null> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const config = parseChromaConfig({ key: AVATAR_KEY });
    const box = canvas?.parentElement;
    const renderer = canvas && config ? createChromaRenderer(canvas) : null;
    if (!canvas || !video || !config || !box || !renderer) return;
    let handle = 0;
    let stopped = false;
    const tick = () => {
      if (stopped) return;
      if (video.readyState >= 2 && video.videoWidth > 0) {
        renderer.render(video, config);
        box.dataset.live = "true";
      }
      handle =
        "requestVideoFrameCallback" in video
          ? video.requestVideoFrameCallback(tick)
          : window.requestAnimationFrame(tick);
    };
    tick();
    return () => {
      stopped = true;
      if ("cancelVideoFrameCallback" in video) video.cancelVideoFrameCallback(handle);
      else window.cancelAnimationFrame(handle);
      renderer.dispose();
      delete box.dataset.live;
    };
  }, [videoRef]);
  return <canvas ref={canvasRef} className="stage-editor-keyed" aria-hidden="true" />;
}
