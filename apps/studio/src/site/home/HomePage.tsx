import { SiteFrame } from "../components/SiteFrame";
import { useDocumentTitle } from "../useDocumentTitle";
import { FinalCTA } from "./FinalCTA";
import { HeroSection } from "./HeroSection";
import { FAQSection } from "./FAQSection";
import { PricingSection } from "./PricingSection";
import { ProductOverview } from "./ProductOverview";
import { ResourceSection } from "./ResourceSection";
import { TrustBand } from "./TrustBand";
import { WorkflowSection } from "./WorkflowSection";

export function HomePage() {
  useDocumentTitle(
    "LIVENTO - Người dẫn AI livestream bán hàng trên Facebook",
    "Chọn Người dẫn AI, nghe thử giọng nói, chuẩn bị kịch bản và vận hành Facebook Live. Giá và hạn dùng được công bố theo từng gói.",
  );

  return (
    <SiteFrame className="public-p1">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(publicHomepageSchema).replace(/</g, "\\u003c"),
        }}
      />
      <HeroSection />
      <TrustBand />
      <ProductOverview />
      <WorkflowSection />
      <PricingSection />
      <ResourceSection />
      <FAQSection />
      <FinalCTA />
    </SiteFrame>
  );
}
import { publicHomepageSchema } from "@livento/web-contract";
