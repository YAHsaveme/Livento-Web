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
  media: {
    // No motion request until a reviewed master has been delivered.
    motionSource: null as string | null,
    poster: "/assets/livento/visual/assistant-orb-hero.webp",
    image: { alt: "", "aria-hidden": true, loading: "lazy", fetchPriority: "low" },
    video: {
      muted: true, loop: true, playsInline: true, autoPlay: true,
      preload: "none", "aria-hidden": true, tabIndex: -1,
      disablePictureInPicture: true,
    },
  },
} as const;

export function assistantMotionSource(
  source: string | null,
  policy: { reducedMotion: boolean; saveData: boolean; failed: boolean },
) {
  return source && !policy.reducedMotion && !policy.saveData && !policy.failed ? source : null;
}

/** Fail closed before hydration; preference changes also unmount active media. */
export function observeAssistantMotion(notify: (allowed: boolean) => void, host: Window = window) {
  const preference = host.matchMedia("(prefers-reduced-motion: reduce)");
  const connection = (host.navigator as Navigator & {
    connection?: EventTarget & { saveData?: boolean };
  }).connection;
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
