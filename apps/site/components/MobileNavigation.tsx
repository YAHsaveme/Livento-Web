"use client";

import { primaryNavigation, routePaths } from "@livento/web-contract";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { migrationHref } from "@/lib/legacy";

export function MobileNavigation() {
  const [open, setOpen] = useState(false);

  return (
    <div className="mobile-navigation">
      <button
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
          <Link href={routePaths.login} onClick={() => setOpen(false)}>
            Đăng nhập
          </Link>
          <Link
            className="button button-primary"
            href={routePaths.register}
            onClick={() => setOpen(false)}
          >
            Tạo tài khoản
          </Link>
        </nav>
      )}
    </div>
  );
}
