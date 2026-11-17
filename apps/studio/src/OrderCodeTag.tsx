import { useEffect, useState, type CSSProperties } from "react";
import {
  applyPoll,
  holdRemaining,
  initialOverlayState,
  parseOverlayPayload,
  pollDelay,
  visibleCode,
  type OverlayState,
  type PollResult,
} from "./orderCodeTagState";
import { orderTagScale, stageZ, type StageObject } from "./studio/stageLayout";

const FETCH_TIMEOUT_MS = 4_000;
const SWAP_OUT_MS = 150;

async function fetchOverlay(url: string, signal: AbortSignal): Promise<PollResult> {
  try {
    const response = await fetch(url, { credentials: "omit", cache: "no-store", signal });
    if (!response.ok) return { ok: false };
    return parseOverlayPayload(await response.json());
  } catch {
    return { ok: false };
  }
}

// Polls the public overlay endpoint and returns the code to show (null = hide). It never
// throws and never surfaces an error: a broken poll only ever hides the tag.
function useOverlayCode(url: string): string | null {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    let state: OverlayState = initialOverlayState;
    let pollTimer = 0;
    let holdTimer = 0;
    let disposed = false;
    // One controller per poll: a timed-out poll must not poison the next ones.
    let current: AbortController | null = null;
    const render = () => {
      window.clearTimeout(holdTimer);
      const now = Date.now();
      setCode(visibleCode(state, now));
      const remaining = holdRemaining(state, now);
      if (remaining > 0) holdTimer = window.setTimeout(render, remaining + 1);
    };
    const poll = async () => {
      const controller = new AbortController();
      current = controller;
      const timeout = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      const result = await fetchOverlay(url, controller.signal);
      window.clearTimeout(timeout);
      if (disposed) return;
      state = applyPoll(state, result, Date.now());
      render();
      pollTimer = window.setTimeout(() => void poll(), pollDelay(state.failures));
    };
    void poll();
    return () => {
      disposed = true;
      current?.abort();
      window.clearTimeout(pollTimer);
      window.clearTimeout(holdTimer);
    };
  }, [url]);
  return code;
}

// Without a layout the card keeps its CSS band; with one it is centred on (x_pct, y_pct), and w_pct
// scales it relative to its natural width.
export function orderTagPlacedStyle(layout: StageObject): CSSProperties {
  return {
    left: `${layout.x_pct}%`,
    top: `${layout.y_pct}%`,
    zIndex: stageZ(layout, "order_tag"),
    "--lv-tag-pose": `rotate(${layout.rotation_deg ?? 0}deg) scale(${orderTagScale(layout.w_pct)})`,
  } as CSSProperties;
}

export function OrderCodeTag({ overlayUrl, layout }: { overlayUrl: string; layout?: StageObject }) {
  const target = useOverlayCode(overlayUrl);
  const [text, setText] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  // New code: slide down (SWAP_OUT_MS), swap the text, slide up (CSS transition on .is-shown).
  useEffect(() => {
    if (target === text) {
      setShown(target !== null);
      return;
    }
    if (text === null && target !== null) {
      setText(target);
      setShown(true);
      return;
    }
    setShown(false);
    const timer = window.setTimeout(() => {
      setText(target);
      setShown(target !== null);
    }, SWAP_OUT_MS);
    return () => window.clearTimeout(timer);
  }, [target, text]);
  return (
    <div
      className={`livento-order-tag${layout ? " is-placed" : ""}${shown ? " is-shown" : ""}`}
      style={layout ? orderTagPlacedStyle(layout) : undefined}
      data-state={shown ? "visible" : "hidden"}
      aria-hidden="true"
    >
      {text && (
        <>
          <span className="livento-order-tag-kicker">CHỐT ĐƠN</span>
          <strong className="livento-order-tag-code">{text}</strong>
          <span className="livento-order-tag-hint">Bình luận: Chốt {text} + số lượng</span>
        </>
      )}
    </div>
  );
}
