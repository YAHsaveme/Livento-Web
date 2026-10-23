import { primaryNavigation } from "@livento/web-contract";
import { SessionActions } from "./SessionActions";
import Link from "next/link";
import { migrationHref } from "@/lib/legacy";
import { Brand } from "./Brand";
import { MobileNavigation } from "./MobileNavigation";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="shell-container site-header-inner">
        <Brand />
        <nav className="desktop-navigation" aria-label="Điều hướng chính">
          {primaryNavigation.map((item) => (
            <Link key={item.label} href={migrationHref(item.href)}>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="site-header-actions">
          <SessionActions />
        </div>
        <MobileNavigation />
      </div>
    </header>
  );
}
