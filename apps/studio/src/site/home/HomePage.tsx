import { SiteFrame } from "../components/SiteFrame";
import { useDocumentTitle } from "../useDocumentTitle";
import { FinalCTA } from "./FinalCTA";
import { DownloadSection } from "./DownloadSection";
import { HeroSection } from "./HeroSection";
import { MarketplacePreview } from "./MarketplacePreview";
import { PlatformSection } from "./PlatformSection";
import { PricingSection } from "./PricingSection";
import { ProductOverview } from "./ProductOverview";
import { ResourceSection } from "./ResourceSection";
import { TrustBand } from "./TrustBand";
import { WorkflowSection } from "./WorkflowSection";

export function HomePage() {
  useDocumentTitle(
    "LIVENTO - Nền tảng Ng??i d?n AI livestream cho doanh nghiệp Việt",
    "Tạo và vận hành Ng??i d?n AI livestream đa nền tảng với kiểm duyệt, báo cáo hiệu quả và kiểm soát ngân sách tại một nơi.",
  );

  return (
    <SiteFrame>
      <HeroSection />
      <TrustBand />
      <ProductOverview />
      <WorkflowSection />
      <MarketplacePreview />
      <PlatformSection />
      <PricingSection />
      <DownloadSection />
      <ResourceSection />
      <FinalCTA />
    </SiteFrame>
  );
}
