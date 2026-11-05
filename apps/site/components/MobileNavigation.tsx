"use client";

import { primaryNavigation } from "@livento/web-contract";
import { SessionActions } from "./SessionActions";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { migrationHref } from "@/lib/legacy";

export function MobileNavigation() {
  const [open, setOpen] = useState(false);

  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [open]);

  return (
    <div className="mobile-navigation">
      <button
        ref={trigger}
        className="icon-button"
        type="button"
        aria-label={open ? "Đóng menu" : "Mở menu"}
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen((current) => !current)}
      >
        {open ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
      </button>
      {open && (
        <nav id="mobile-menu" aria-label="Điều hướng trên điện thoại">
          {primaryNavigation.map((item) => (
            <Link key={item.label} href={migrationHref(item.href)} onClick={() => setOpen(false)}>
              {item.label}
            </Link>
          ))}
          <SessionActions />
        </nav>
      )}
    </div>
  );
}
