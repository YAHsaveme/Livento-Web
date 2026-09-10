import type { ReactNode } from "react";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { SiteAmbientBackdrop, SiteExperience } from "./SiteExperience";

export function SiteFrame({ children }: { children: ReactNode }) {
  return (
    <div className="marketing-root">
      <SiteAmbientBackdrop />
      <SiteHeader />
      <SiteExperience>{children}</SiteExperience>
      <SiteFooter />
    </div>
  );
}
