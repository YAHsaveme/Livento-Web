/** Shared presentation policy; support transports stay application-owned. */
export const assistantPresentation = {
  identity: "Trợ lý AI LIVENTO",
  status: "Sẵn sàng hỗ trợ",
  welcome:
    "Xin chào, tôi là Trợ lý AI LIVENTO. Tôi có thể hỗ trợ bạn bắt đầu, chọn gói phút, Facebook Live và tài khoản.",
  privacy: "Không gửi mật khẩu, mã OTP hoặc thông tin thẻ.",
  handoff: "Trợ lý chưa thể xử lý đầy đủ yêu cầu này. Bạn có thể liên hệ trực tiếp với LIVENTO.",
  openLabel: "Mở Trợ lý AI LIVENTO",
  closeLabel: "Thu nhỏ Trợ lý AI LIVENTO",
  connectionFallback: "Chưa thể kết nối Trợ lý AI LIVENTO.",
  introHeading: "Bạn muốn tìm hiểu điều gì?",
  introHelper: "Chọn một câu hỏi nhanh hoặc nhập nội dung bên dưới.",
  promptsLabel: "Câu hỏi nhanh",
  loadingText: "Đang tìm câu trả lời phù hợp",
  handoffHeading: "Cần nhân viên hỗ trợ tiếp",
  composerLabel: "Câu hỏi của bạn",
  composerPlaceholder: "Nhập câu hỏi…",
  sendLabel: "Gửi câu hỏi",
  retryLabel: "Thử lại",
  supportLabel: "Gửi yêu cầu hỗ trợ",
  emailLabel: "Email LIVENTO",
  customerLabel: "Bạn",
  agentLabel: "LIVENTO",
  quickPrompts: [
    ["Cách bắt đầu", "Tôi cần làm gì để bắt đầu với LIVENTO?"],
    ["Gói phút", "Các gói phút của LIVENTO hoạt động như thế nào?"],
    ["Facebook Live", "LIVENTO hỗ trợ quy trình Facebook Live như thế nào?"],
    ["Tài khoản", "Tôi cần hỗ trợ về tài khoản LIVENTO."],
  ] as const,
  interaction: {
    scrollIdleDelayMs: 240,
    suppressionSelector: '[data-scene="ai-host-stage"]',
  },
  gaze: {
    reachPx: 240,
    deadzonePx: 4,
    tauMs: 90,
    maxFrameMs: 50,
    settleEpsilon: 0.002,
    rangeXPercent: 4.7,
    rangeYPercent: 3.9,
    precision: 3,
  },
  mascot: {
    replyPhaseMs: { speaking: 900, success: 800 },
    eyeVariantByState: {
      idle: "face",
      listening: "face",
      thinking: "narrow",
      speaking: "face",
      success: "smile",
      error: "low",
      handoff: "face",
    },
  },
  spatialLayers: [
    "assistant-core-halo",
    "assistant-core-orbit assistant-core-orbit-rear",
    "assistant-core-glass",
    "assistant-core-inner",
    "assistant-core-light",
    "assistant-core-caustic",
    "assistant-core-orbit assistant-core-orbit-front",
    "assistant-core-face",
    "assistant-core-face assistant-core-face-narrow",
    "assistant-core-face assistant-core-face-smile",
    "assistant-core-face assistant-core-face-low",
  ],
  media: {
    // No motion request until a reviewed master has been delivered.
    motionSource: null as string | null,
    poster: "/assets/livento/visual/assistant-orb-hero.webp",
    image: { alt: "", "aria-hidden": true, loading: "lazy", fetchPriority: "low" },
    video: {
      muted: true,
      loop: true,
      playsInline: true,
      autoPlay: true,
      preload: "none",
      "aria-hidden": true,
      tabIndex: -1,
      disablePictureInPicture: true,
    },
  },
} as const;

/** Shared non-modal shell lifecycle. Support transports remain adapter-owned. */
export function observeAssistantPanel(
  elements: {
    root: HTMLElement;
    composer: HTMLElement;
    launcher: HTMLElement;
    close: (restoreFocus?: boolean) => void;
  },
  host: Window = window,
) {
  const frame = host.requestAnimationFrame(() => elements.composer.focus({ preventScroll: true }));
  const escape = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    elements.close(true);
  };
  const outside = (event: PointerEvent) => {
    if (!elements.root.contains(event.target as Node)) elements.close(false);
  };
  host.document.addEventListener("keydown", escape);
  host.document.addEventListener("pointerdown", outside);
  return () => {
    host.cancelAnimationFrame(frame);
    host.document.removeEventListener("keydown", escape);
    host.document.removeEventListener("pointerdown", outside);
  };
}

/** Keep both launcher and composer inside the visual viewport when a keyboard opens. */
export function observeAssistantViewport(root: HTMLElement, host: Window = window) {
  const viewport = host.visualViewport;
  if (!viewport) return () => {};
  const measure = () => {
    root.style.setProperty("--assistant-visible-height", `${viewport.height}px`);
    root.style.setProperty(
      "--assistant-viewport-bottom",
      `${Math.max(0, host.innerHeight - viewport.height - viewport.offsetTop)}px`,
    );
  };
  viewport.addEventListener("resize", measure);
  viewport.addEventListener("scroll", measure);
  measure();
  return () => {
    viewport.removeEventListener("resize", measure);
    viewport.removeEventListener("scroll", measure);
    root.style.removeProperty("--assistant-visible-height");
    root.style.removeProperty("--assistant-viewport-bottom");
  };
}

export function assistantMotionSource(
  source: string | null,
  policy: { reducedMotion: boolean; saveData: boolean; failed: boolean },
) {
  return source && !policy.reducedMotion && !policy.saveData && !policy.failed ? source : null;
}

/** Fail closed before hydration; preference changes also unmount active media. */
export function observeAssistantMotion(notify: (allowed: boolean) => void, host: Window = window) {
  const preference = host.matchMedia("(prefers-reduced-motion: reduce)");
  const connection = (
    host.navigator as Navigator & {
      connection?: EventTarget & { saveData?: boolean };
    }
  ).connection;
  const publish = () => notify(!preference.matches && !connection?.saveData);
  preference.addEventListener("change", publish);
  connection?.addEventListener("change", publish);
  publish();
  return () => {
    preference.removeEventListener("change", publish);
    connection?.removeEventListener("change", publish);
  };
}

export type AssistantPassiveState = "idle" | "scrolling" | "suppressed-region";
export function assistantVisibilityState(open: boolean, passive: AssistantPassiveState) {
  return open ? "open" : passive;
}

/** One lifecycle owner for scroll bursts, nested scrollers and cinematic visibility. */
export function observeAssistantVisibility(
  notify: (state: AssistantPassiveState) => void,
  host: Window = window,
) {
  let scrolling = false;
  let timer: number | undefined;
  const visible = new Set<Element>();
  const publish = () =>
    notify(visible.size ? "suppressed-region" : scrolling ? "scrolling" : "idle");
  const onScroll = () => {
    scrolling = true;
    host.clearTimeout(timer);
    publish();
    timer = host.setTimeout(() => {
      scrolling = false;
      publish();
    }, assistantPresentation.interaction.scrollIdleDelayMs);
  };
  const observer =
    typeof IntersectionObserver === "undefined"
      ? undefined
      : new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) visible.add(entry.target);
            else visible.delete(entry.target);
          }
          publish();
        });
  const registered = new Set<Element>();
  const syncRegions = () => {
    const current = new Set(
      host.document.querySelectorAll(assistantPresentation.interaction.suppressionSelector),
    );
    for (const region of registered) {
      if (!current.has(region)) {
        observer?.unobserve(region);
        registered.delete(region);
        visible.delete(region);
      }
    }
    for (const region of current) {
      if (!registered.has(region)) {
        registered.add(region);
        observer?.observe(region);
      }
    }
    publish();
  };
  syncRegions();
  const mutations =
    typeof MutationObserver === "undefined" ? undefined : new MutationObserver(syncRegions);
  mutations?.observe(host.document.documentElement, { childList: true, subtree: true });
  host.addEventListener("scroll", onScroll, { passive: true, capture: true });
  publish();
  return () => {
    host.clearTimeout(timer);
    host.removeEventListener("scroll", onScroll, true);
    observer?.disconnect();
    mutations?.disconnect();
  };
}

export type AssistantReplyPhase = "speaking" | "success" | null;
export function assistantMascotState(input: {
  open: boolean;
  loading: boolean;
  error: boolean;
  handoff: boolean;
  reply: AssistantReplyPhase;
}) {
  return input.loading
    ? "thinking"
    : input.error
      ? "error"
      : input.handoff
        ? "handoff"
        : (input.reply ?? (input.open ? "listening" : "idle"));
}
export function nextAssistantReplyPhase(phase: AssistantReplyPhase): AssistantReplyPhase {
  return phase === "speaking" ? "success" : null;
}
export type AssistantGazeVector = { x: number; y: number };
export function assistantGazeEnabled(policy: { reducedMotion: boolean; finePointer: boolean }) {
  return !policy.reducedMotion && policy.finePointer;
}
export function computeAssistantGaze(
  pointer: AssistantGazeVector,
  center: AssistantGazeVector,
  options: { reachPx?: number } = {},
): AssistantGazeVector {
  const reach = options.reachPx ?? assistantPresentation.gaze.reachPx;
  if (![pointer.x, pointer.y, center.x, center.y, reach].every(Number.isFinite) || reach <= 0)
    return { x: 0, y: 0 };
  const dx = pointer.x - center.x,
    dy = pointer.y - center.y,
    distance = Math.hypot(dx, dy);
  if (distance < assistantPresentation.gaze.deadzonePx) return { x: 0, y: 0 };
  const ratio = Math.min(1, distance / reach),
    magnitude = ratio * (2 - ratio);
  const round = (value: number) => Number(value.toFixed(assistantPresentation.gaze.precision)) || 0;
  const result = { x: round((dx / distance) * magnitude), y: round((dy / distance) * magnitude) };
  // Nearest rounding can cross the circle; move its dominant axis inward one quantum.
  if (Math.hypot(result.x, result.y) > 1) {
    const axis = Math.abs(result.x) >= Math.abs(result.y) ? "x" : "y";
    result[axis] = round(
      result[axis] - Math.sign(result[axis]) * 10 ** -assistantPresentation.gaze.precision,
    );
  }
  return result;
}
export function stepAssistantGaze(
  current: AssistantGazeVector,
  target: AssistantGazeVector,
  dtMs: number,
  tauMs: number,
): AssistantGazeVector {
  const alpha = 1 - Math.exp(-dtMs / tauMs);
  return {
    x: current.x + (target.x - current.x) * alpha,
    y: current.y + (target.y - current.y) * alpha,
  };
}
/** Framework-neutral gaze owner. Pointer events only sample; one frame reads then writes. */
export function observeAssistantGaze(root: HTMLElement, host: Window = window): () => void {
  const policy = assistantPresentation.gaze;
  const reduced = host.matchMedia("(prefers-reduced-motion: reduce)");
  const fine = host.matchMedia("(hover: hover) and (pointer: fine)");
  const zero = (): AssistantGazeVector => ({ x: 0, y: 0 });
  const states = new Map<
    HTMLElement,
    { current: AssistantGazeVector; target: AssistantGazeVector }
  >();
  const written = new WeakMap<HTMLElement, string>();
  let sample: AssistantGazeVector | null = null;
  let dirty = false,
    enabled = false,
    disposed = false;
  let frame: number | undefined, previous: number | undefined;
  const cores = () => [...root.querySelectorAll<HTMLElement>(".assistant-core")];
  const write = (core: HTMLElement, value: AssistantGazeVector) => {
    const x = String(Number(value.x.toFixed(policy.precision)) || 0);
    const y = String(Number(value.y.toFixed(policy.precision)) || 0);
    const key = `${x},${y}`;
    if (written.get(core) === key) return;
    core.style.setProperty("--assistant-gaze-x", x);
    core.style.setProperty("--assistant-gaze-y", y);
    written.set(core, key);
  };
  const schedule = () => {
    if (!disposed && enabled && !host.document.hidden && frame === undefined)
      frame = host.requestAnimationFrame(tick);
  };
  function tick(timestamp: number) {
    frame = undefined;
    const dt = Math.max(
      1,
      Math.min(policy.maxFrameMs, previous === undefined ? 16.7 : timestamp - previous),
    );
    previous = timestamp;
    const pinned =
      root.dataset.assistantMascot === "handoff" ||
      root.dataset.assistantState === "suppressed-region";
    if (dirty) {
      const currentCores = cores();
      const present = new Set(currentCores);
      // No inline writes until every core's viewport rect has been read.
      for (const core of currentCores) {
        const rect = core.getBoundingClientRect();
        const target =
          sample && !pinned
            ? computeAssistantGaze(sample, {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
              })
            : zero();
        const state = states.get(core) ?? { current: zero(), target: zero() };
        state.target = target;
        states.set(core, state);
      }
      for (const core of states.keys())
        if (!present.has(core)) {
          core.style.removeProperty("--assistant-gaze-x");
          core.style.removeProperty("--assistant-gaze-y");
          states.delete(core);
        }
      dirty = false;
    }
    if (sample && root.dataset.assistantGaze !== "tracking")
      root.dataset.assistantGaze = "tracking";
    let moving = false;
    for (const [core, state] of states) {
      if (pinned) state.target = zero();
      state.current = stepAssistantGaze(state.current, state.target, dt, policy.tauMs);
      if (
        Math.hypot(state.current.x - state.target.x, state.current.y - state.target.y) <
        policy.settleEpsilon
      )
        state.current = { ...state.target };
      else moving = true;
      write(core, state.current);
    }
    if (moving) schedule();
    else previous = undefined;
  }
  const reset = () => {
    sample = null;
    dirty = true;
    root.dataset.assistantGaze = enabled ? "idle" : "off";
    schedule();
  };
  const snap = () => {
    if (frame !== undefined) host.cancelAnimationFrame(frame);
    frame = undefined;
    previous = undefined;
    sample = null;
    dirty = false;
    for (const core of cores()) {
      states.set(core, { current: zero(), target: zero() });
      write(core, zero());
    }
    root.dataset.assistantGaze = enabled ? "idle" : "off";
  };
  const move = (event: PointerEvent) => {
    if (host.document.hidden) return;
    if (event.pointerType !== "mouse") {
      reset();
      return;
    }
    sample = { x: event.clientX, y: event.clientY };
    dirty = true;
    schedule();
  };
  const down = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") reset();
  };
  const visibility = () => {
    if (host.document.hidden) snap();
  };
  const pointers = (attach: boolean) => {
    if (attach) {
      host.document.addEventListener("pointermove", move, { passive: true });
      host.document.addEventListener("pointerdown", down, { passive: true });
      host.document.addEventListener("pointercancel", reset);
      host.document.documentElement.addEventListener("pointerleave", reset);
      host.addEventListener("blur", reset);
    } else {
      host.document.removeEventListener("pointermove", move);
      host.document.removeEventListener("pointerdown", down);
      host.document.removeEventListener("pointercancel", reset);
      host.document.documentElement.removeEventListener("pointerleave", reset);
      host.removeEventListener("blur", reset);
    }
  };
  const sync = () => {
    const next = assistantGazeEnabled({
      reducedMotion: reduced.matches,
      finePointer: fine.matches,
    });
    if (next !== enabled) {
      pointers(next);
      enabled = next;
    }
    snap();
  };
  reduced.addEventListener("change", sync);
  fine.addEventListener("change", sync);
  host.document.addEventListener("visibilitychange", visibility);
  const mutations =
    typeof MutationObserver === "undefined"
      ? undefined
      : new MutationObserver(() => {
          if (!sample) return;
          dirty = true;
          schedule();
        });
  mutations?.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-assistant-mascot", "data-assistant-state"],
  });
  sync();
  return () => {
    if (disposed) return;
    disposed = true;
    pointers(false);
    reduced.removeEventListener("change", sync);
    fine.removeEventListener("change", sync);
    host.document.removeEventListener("visibilitychange", visibility);
    if (frame !== undefined) host.cancelAnimationFrame(frame);
    mutations?.disconnect();
    for (const core of new Set([...states.keys(), ...cores()])) {
      core.style.removeProperty("--assistant-gaze-x");
      core.style.removeProperty("--assistant-gaze-y");
    }
    states.clear();
    delete root.dataset.assistantGaze;
  };
}
