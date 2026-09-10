import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SupportDock } from "@/components/SupportDock";

export default function MarketingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="marketing-shell">
      <div className="ambient-signal" aria-hidden="true" />
      <SiteHeader />
      {children}
      <SiteFooter />
      <SupportDock />
    </div>
  );
}
