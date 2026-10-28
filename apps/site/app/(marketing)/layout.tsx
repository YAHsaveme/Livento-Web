import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SupportDock } from "@/components/SupportDock";

export default function MarketingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="marketing-shell public-site-shell">
      <a className="public-skip-link" href="#main-content">
        Bỏ qua điều hướng
      </a>
      <SiteHeader />
      {children}
      <SiteFooter />
      <SupportDock />
    </div>
  );
}
