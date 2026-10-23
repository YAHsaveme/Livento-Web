"use client";
import { liventoBrand } from "@livento/web-contract";
import { useEffect, useRef, useState } from "react";
import { CircleHelp } from "lucide-react";
import { legacyStudioHref } from "@/lib/legacy";
import { usePublicSession } from "./SessionActions";
export function SupportDock() {
  const authenticated = usePublicSession();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLAnchorElement>("a")?.focus();
    const close = () => {
      setOpen(false);
      try {
        localStorage.setItem("livento.support.collapsed", "true");
      } catch {}
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        trigger.current?.focus();
      }
    };
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open]);
  const toggle = () => {
    setOpen(!open);
    try {
      localStorage.setItem("livento.support.collapsed", String(open));
    } catch {}
  };
  return (
    <aside ref={root} className="support-dock support-dock-compact" aria-label="Trợ giúp LIVENTO">
      {open && (
        <section id="support-options" className="support-popover" aria-label="Trợ giúp">
          <a href="/tro-giup">Hướng dẫn</a>
          <a href="/lien-he">Gửi yêu cầu hỗ trợ</a>
          {authenticated && <a href={legacyStudioHref({ feedback: "1" })}>Góp ý</a>}
          <a href={"mailto:" + liventoBrand.support.email}>Email</a>
          <a href={liventoBrand.support.hotlineHref}>Hotline {liventoBrand.support.hotlineLabel}</a>
          <button
            type="button"
            onClick={() => {
              toggle();
              trigger.current?.focus();
            }}
          >
            Đóng
          </button>
        </section>
      )}
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="support-options"
        onClick={toggle}
      >
        <CircleHelp size={18} aria-hidden="true" /> Trợ giúp
      </button>
    </aside>
  );
}
