import { liventoBrand } from "@livento/web-contract";
import { CircleHelp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePublicSession } from "../components/usePublicSession";
import { SupportChat } from "./SupportChat";

const { email, hotlineHref, hotlineLabel } = liventoBrand.support;
const storageKey = "livento.support.collapsed";
export function SupportDock() {
  const authenticated = usePublicSession({ probe: false });
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === "false";
    } catch {
      return false;
    }
  });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const inStudio = window.location.pathname === "/studio";
  const close = (restore = false) => {
    setOpen(false);
    if (restore) trigger.current?.focus();
  };
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, String(!open));
    } catch {
      /* Storage is optional. */
    }
    if (!open) return;
    root.current?.querySelector<HTMLAnchorElement>("a")?.focus();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close(true);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const external = inStudio ? { target: "_blank", rel: "noopener" } : {};
  return (
    <div
      ref={root}
      className="support-dock support-dock-compact"
      aria-label="Trợ giúp LIVENTO"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      {open && (
        <section id="support-options" className="support-popover" aria-label="Trợ giúp">
          <a href="/tro-giup" {...external}>
            Hướng dẫn
          </a>
          <a href="/lien-he" {...external}>
            Gửi yêu cầu hỗ trợ
          </a>
          {authenticated &&
            (inStudio ? (
              <button
                type="button"
                onClick={() => {
                  close(true);
                  window.dispatchEvent(new Event("livento:open-feedback"));
                }}
              >
                Góp ý
              </button>
            ) : (
              <a href="/studio?feedback=1">Góp ý</a>
            ))}
          <a href={"mailto:" + email} data-contact-channel="email">
            Email
          </a>
          <a href={hotlineHref} data-contact-channel="hotline">
            Hotline {hotlineLabel}
          </a>
          {import.meta.env.VITE_LIVENTO_SUPPORT_CHAT_ENABLED === "true" && <SupportChat />}
          <button type="button" onClick={() => close(true)}>
            Đóng
          </button>
        </section>
      )}
      <button
        ref={trigger}
        type="button"
        className="support-help-trigger"
        aria-expanded={open}
        aria-controls="support-options"
        onClick={() => setOpen(!open)}
      >
        <CircleHelp size={18} aria-hidden="true" /> Trợ giúp
      </button>
    </div>
  );
}
