import type { ReactNode } from "react";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { SiteAmbientBackdrop, SiteExperience } from "./SiteExperience";

export function SiteFrame({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`marketing-root ${className}`}>
      {className !== "public-p1" && <SiteAmbientBackdrop />}
      <a className="public-skip-link" href="#main-content">
        Bỏ qua điều hướng
      </a>
      <SiteHeader />
      <SiteExperience>{children}</SiteExperience>
      <SiteFooter />
    </div>
  );
}
