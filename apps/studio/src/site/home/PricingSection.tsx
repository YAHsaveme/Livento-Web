import { TopupPacks } from "../../customer/TopupPacks";
export function PricingSection() {
  return (
    <section className="site-section pricing-section" id="bang-gia" aria-labelledby="pricing-title">
      <div className="site-container">
        <div className="section-heading">
          <div>
            <h2 id="pricing-title">Chọn phút live theo lịch bán hàng.</h2>
          </div>
        </div>
        {/* TopupPacks already states the credit rule, expiry, no-refund and trial terms. */}
        <TopupPacks />
      </div>
    </section>
  );
}
