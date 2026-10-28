import { useEffect, useRef, type ReactNode } from "react";

const revealSelector = [
  ":scope > section",
  ".section-heading",
  ".product-layout > *",
  ".workflow-grid > *",
  ".marketplace-layout > *",
  ".platform-name-grid",
  ".pricing-intro > *",
  ".pricing-grid",
  ".resource-grid > *",
  ".download-device-list > *",
  ".download-web-card",
].join(",");

export function SiteExperience({ children }: { children: ReactNode }) {
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = mainRef.current;
    if (!root) return;

    const targets = Array.from(root.querySelectorAll<HTMLElement>(revealSelector));
    if (targets.length === 0) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || !("IntersectionObserver" in window)) {
      targets.forEach((target) => target.classList.add("is-reveal-visible"));
      return;
    }

    targets.forEach((target, index) => {
      target.dataset.scrollReveal = "";
      target.style.setProperty("--reveal-delay", `${Math.min(index % 4, 3) * 70}ms`);
    });
    root.classList.add("site-reveal-ready");

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          (entry.target as HTMLElement).classList.add("is-reveal-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -7% 0px" },
    );

    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, []);

  return (
    <main id="main-content" tabIndex={-1} ref={mainRef} className="site-page-transition">
      {children}
    </main>
  );
}

export function SiteAmbientBackdrop() {
  return (
    <div className="site-ambient" aria-hidden="true">
      <span className="site-ambient-beam site-ambient-beam-one" />
      <span className="site-ambient-beam site-ambient-beam-two" />
      <span className="site-ambient-signal" />
    </div>
  );
}
