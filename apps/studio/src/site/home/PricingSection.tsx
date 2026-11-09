import { PricingPlans } from "../../customer/PricingPlans";
export function PricingSection() {
  return (
    <section className="site-section pricing-section" id="bang-gia" aria-labelledby="pricing-title">
      <div className="site-container">
        <div className="section-heading">
          <div>
            <h2 id="pricing-title">
              Chọn gói <b>vừa nhu cầu</b> của shop
            </h2>
          </div>
        </div>
        <PricingPlans />
      </div>
    </section>
  );
}
