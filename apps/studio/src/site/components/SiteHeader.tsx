import { primaryNavigation, routePaths } from "@livento/web-contract";
import { ArrowRight, Menu, X } from "lucide-react";
import { useState } from "react";
import { usePublicSession } from "./usePublicSession";
import { Brand } from "./Brand";

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const authenticated = usePublicSession();
  const actions =
    authenticated === undefined ? null : authenticated ? (
      <a className="site-button site-button-primary" href="/studio">
        Vào Studio
      </a>
    ) : (
      <>
        <a className="site-login-link" href={`${routePaths.login}?returnTo=%2Fstudio`}>
          Đăng nhập
        </a>
        <a className="site-button site-button-primary" href={routePaths.register}>
          Tạo tài khoản <ArrowRight size={17} />
        </a>
      </>
    );

  return (
    <header className="site-header">
      <div className="site-container site-header-inner">
        <Brand />
        <nav className={`site-nav${open ? " is-open" : ""}`} aria-label="Điều hướng chính">
          {primaryNavigation.map((item) => (
            <a key={item.label} href={item.href} onClick={() => setOpen(false)}>
              {item.label}
            </a>
          ))}
          <div className="site-nav-mobile-actions">{actions}</div>
        </nav>
        <div className="site-header-actions">{actions}</div>
        <button
          className="site-menu-button"
          type="button"
          aria-label={open ? "Đóng menu" : "Mở menu"}
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
    </header>
  );
}
