import { creditConversionText, formatCreditAmount } from "@livento/web-contract";
import {
  ArrowRight,
  Check,
  ChevronDown,
  LoaderCircle,
  Minus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import pricingStudioImage from "../../../assets/livento-pricing-studio.webp";
import { creditBenefitText } from "../../customer/billingText";
import { customerApi } from "../../customer/api";
import { TopupPacks } from "../../customer/TopupPacks";
import { formatVND } from "../../customer/format";
import type { PlanEntitlementDefinition, ServicePlan } from "../../customer/types";

const groupLabels: Record<string, string> = {
  ai: "KOL AI & giọng nói",
  content: "Sản phẩm & kịch bản",
  team: "Đội ngũ & phê duyệt",
  stream: "Phiên livestream",
  platform: "Nền tảng",
  engagement: "Tương tác trực tiếp",
  safety: "Kiểm duyệt & an toàn",
  quality: "Chất lượng & thương hiệu",
  storage: "Ghi hình & lưu trữ",
  analytics: "Báo cáo & kết nối",
  governance: "Ngân sách",
  support: "Hỗ trợ",
};

const valueLabels: Record<string, string> = {
  basic: "Cơ bản",
  realtime: "Theo thời gian thực",
  advanced: "Nâng cao",
  custom_industry: "Tùy chỉnh theo ngành",
  enterprise_critical: "Hỗ trợ doanh nghiệp ưu tiên",
  standard: "Tiêu chuẩn",
  small: "Nhỏ",
  none: "Không watermark",
  product_overlay: "Product overlay",
  logo_colors_cta: "Logo, màu & CTA",
  full: "Đầy đủ",
  brand_library_full: "Đầy đủ + thư viện thương hiệu",
  usage: "Theo dõi mức sử dụng",
  session_summary: "Tóm tắt phiên",
  comparative: "So sánh đa chiều",
  deep: "Chuyên sâu",
  usage_alerts: "Cảnh báo mức sử dụng",
  alerts_and_auto_downgrade: "Cảnh báo và tự điều chỉnh",
  campaign_allocation_auto_topup: "Phân bổ theo chiến dịch và mua thêm tự động",
  advanced_allocation_downgrade_lock_topup: "Phân bổ linh hoạt và tự bảo vệ ngân sách",
  self_service: "Tự phục vụ",
  email_ticket: "Email và yêu cầu hỗ trợ",
  priority_first_stream_review: "Ưu tiên và đồng hành phiên đầu",
  team_platform_quarterly_review: "Hướng dẫn đội ngũ và đánh giá định kỳ",
};

const metricKeys = ["ai_hosts", "products", "live_credit_minutes", "platform_connections"] as const;

const consultationTracks = [
  {
    title: "Khởi động có kiểm soát",
    description: "Chọn KOL AI, chuẩn bị sản phẩm và rehearsal một phiên trước khi mở rộng.",
  },
  {
    title: "Tăng trưởng đa kênh",
    description: "Tổ chức nội dung, đội hình KOL và luồng tương tác cho nhiều kênh bán.",
  },
  {
    title: "Vận hành theo chiến dịch",
    description: "Quản lý phiên livestream, ghi hình, kiểm duyệt và theo dõi hiệu quả tại một nơi.",
  },
];

function periodLabel(plan: ServicePlan) {
  if (plan.billing_period_unit === "trial") return "Miễn phí";
  if (plan.billing_period_unit === "day") return "trọn 24 giờ";
  if (plan.billing_period_count === 1) return "mỗi tháng";
  if (plan.billing_period_count === 3) return "mỗi 3 tháng";
  if (plan.billing_period_count === 12) return "mỗi năm";
  return `mỗi ${plan.billing_period_count} tháng`;
}

function formatEntitlement(plan: ServicePlan, definition: PlanEntitlementDefinition) {
  const value = plan.entitlements[definition.key];
  if (typeof value === "boolean") {
    return value ? (
      <span className="comparison-yes" aria-label="Có">
        <Check size={16} /> Có
      </span>
    ) : (
      <span className="comparison-no" aria-label="Không">
        <Minus size={16} /> Không
      </span>
    );
  }
  if (typeof value === "number") {
    if (value === 0) return <span className="comparison-no">Chưa có</span>;
    return (
      <span>
        {new Intl.NumberFormat("vi-VN").format(value)}
        {definition.unit ? ` ${definition.unit}` : ""}
      </span>
    );
  }
  if (typeof value === "string") return <span>{valueLabels[value] || value}</span>;
  return <span className="comparison-no">Chưa có</span>;
}

function PlanCard({ plan }: { plan: ServicePlan }) {
  const hasPromotion = plan.original_amount_vnd > plan.amount_vnd;
  const metrics = metricKeys.map((key) => {
    const labels: Record<(typeof metricKeys)[number], string> = {
      ai_hosts: "AI KOL",
      products: "sản phẩm",
      live_credit_minutes: "Credit kèm theo",
      platform_connections: "kết nối",
    };
    return {
      key,
      label: labels[key],
      value:
        key === "live_credit_minutes"
          ? plan.live_credit_minutes
          : Number(plan.entitlements[key] || 0),
    };
  });

  return (
    <article className={`pricing-card${plan.featured ? " featured" : ""}`}>
      <div className="pricing-card-topline">
        <span className="pricing-label">{plan.badge}</span>
        {hasPromotion && (
          <span className="pricing-discount">-{Math.round(plan.discount_percent)}%</span>
        )}
      </div>
      <h3>{plan.name}</h3>
      <p className="pricing-card-description">
        {plan.code === "free"
          ? "Mô phỏng"
          : plan.billing_period_unit === "day"
            ? Number.isFinite(plan.live_credit_minutes)
              ? `Live thử với ${formatCreditAmount(plan.live_credit_minutes)} credit`
              : "Live thử"
            : creditBenefitText(plan.description, plan)}
      </p>
      <div className="pricing-price-block">
        {hasPromotion && <del>{formatVND(plan.original_amount_vnd)}</del>}
        <strong className="pricing-price">{formatVND(plan.amount_vnd)}</strong>
        <span>{periodLabel(plan)}</span>
      </div>
      {plan.monthly_equivalent_vnd !== undefined && plan.billing_period_count > 1 && (
        <p className="pricing-equivalent">
          Tương đương <strong>{formatVND(plan.monthly_equivalent_vnd)}</strong>/tháng
        </p>
      )}
      <p className="pricing-value-note">{creditBenefitText(plan.value_note, plan)}</p>
      <div className="pricing-metrics" aria-label={`Hạn mức nổi bật gói ${plan.name}`}>
        {metrics.map((metric) => (
          <span key={metric.key}>
            <strong>
              {metric.key === "live_credit_minutes"
                ? plan.code === "free"
                  ? "Mô phỏng"
                  : formatCreditAmount(metric.value) + " credit"
                : new Intl.NumberFormat("vi-VN").format(metric.value ?? 0)}
            </strong>
            <small>{metric.label}</small>
          </span>
        ))}
      </div>
      <ul className="pricing-highlights">
        {plan.features.slice(0, 5).map((feature) => (
          <li key={feature}>
            <Check size={16} aria-hidden="true" />
            <span>{creditBenefitText(feature, plan)}</span>
          </li>
        ))}
      </ul>
      <details className="pricing-benefit-details">
        <summary>
          Xem toàn bộ quyền lợi <ChevronDown size={16} />
        </summary>
        <div>
          {plan.benefit_groups.map((group) => (
            <section key={group.title}>
              <h4>{group.title}</h4>
              <ul>
                {group.items.map((item) => (
                  <li key={item}>
                    <Check size={15} aria-hidden="true" />
                    <span>{creditBenefitText(item, plan)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </details>
      <a
        className={`site-button ${plan.featured ? "site-button-primary" : "site-button-outline"}`}
        href={
          plan.checkout_enabled ? `/thanh-toan?plan=${encodeURIComponent(plan.code)}` : "/dang-ky"
        }
      >
        {plan.cta_label} <ArrowRight size={17} />
      </a>
    </article>
  );
}

export function PricingSection() {
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [definitions, setDefinitions] = useState<PlanEntitlementDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    customerApi
      .getPlanCatalog()
      .then((catalog) => {
        if (!active) return;
        setPlans(catalog.plans);
        setDefinitions(catalog.entitlements);
      })
      .catch(() => {
        if (active)
          setError("Bảng giá đang được cập nhật. Vui lòng thử lại sau hoặc liên hệ LIVENTO.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const comparisonGroups = useMemo(() => {
    const grouped = new Map<string, PlanEntitlementDefinition[]>();
    for (const definition of definitions) {
      const items = grouped.get(definition.group_key) || [];
      items.push(definition);
      grouped.set(definition.group_key, items);
    }
    return Array.from(grouped.entries());
  }, [definitions]);

  return (
    <section className="site-section pricing-section" id="bang-gia">
      <div className="site-container">
        <div className="pricing-intro">
          <div className="pricing-intro-copy">
            <span className="site-eyebrow">
              <Sparkles size={15} /> Bảng giá LIVENTO 2026
            </span>
            <h2>Bắt đầu nhỏ. Mở rộng khi phiên live chứng minh hiệu quả.</h2>
            <p>
              Mỗi gói có mức giá, quyền lợi và hạn mức rõ ràng. LIVENTO giúp bạn theo dõi chi phí và
              chủ động nâng gói khi nhu cầu bán hàng tăng lên.
            </p>
            <div className="pricing-trust">
              <span>
                <ShieldCheck size={17} /> Không phí ẩn trong giá gói
              </span>
              <span>
                <Check size={17} /> Giữ nguyên quyền lợi đã mua trong chu kỳ
              </span>
            </div>
          </div>
          <figure className="pricing-intro-visual">
            <img
              src={pricingStudioImage}
              alt="Studio LIVENTO với màn hình AI KOL lớn và bảng điều khiển tương tác livestream"
              loading="lazy"
            />
            <figcaption>Studio KOL AI và dữ liệu vận hành trong cùng một màn hình</figcaption>
          </figure>
        </div>

        {loading && (
          <div className="pricing-state">
            <LoaderCircle className="spin" size={22} /> Đang tải bảng giá
          </div>
        )}
        {!loading && error && (
          <section className="pricing-fallback" aria-labelledby="pricing-fallback-title">
            <header>
              <span className="site-eyebrow">Tư vấn theo nhu cầu thực tế</span>
              <h3 id="pricing-fallback-title">
                Chọn lộ trình phù hợp với cách doanh nghiệp đang bán hàng
              </h3>
              <p>
                {error} Đội LIVENTO sẽ xác nhận đầy đủ giá, hạn mức và quyền lợi trước khi bạn quyết
                định.
              </p>
            </header>
            <div className="pricing-fallback-grid">
              {consultationTracks.map((track, index) => (
                <article key={track.title}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <h4>{track.title}</h4>
                  <p>{track.description}</p>
                </article>
              ))}
            </div>
            <a className="site-button site-button-primary" href="/lien-he">
              Nhận cấu hình và báo giá <ArrowRight size={17} />
            </a>
          </section>
        )}
        {!loading && !error && plans.length === 0 && (
          <div className="pricing-state">
            <strong>Bảng giá chưa có dữ liệu</strong>
            <p>
              Đội ngũ LIVENTO đang cập nhật các gói dịch vụ. Vui lòng liên hệ để nhận báo giá phù
              hợp.
            </p>
          </div>
        )}
        {plans.length > 0 && (
          <>
            <div className="pricing-grid" aria-label="Các gói dịch vụ LIVENTO">
              {plans.map((plan) => (
                <PlanCard plan={plan} key={plan.id} />
              ))}
            </div>

            <section className="pricing-comparison" aria-labelledby="pricing-comparison-title">
              <header>
                <span className="site-eyebrow">So sánh đầy đủ</span>
                <h3 id="pricing-comparison-title">Mọi hạn mức và chức năng, cùng một nơi</h3>
                <p>
                  {creditConversionText} Cuộn ngang trên điện thoại. Một số tính năng cần được
                  TikTok, Facebook hoặc YouTube phê duyệt trước khi sử dụng. Đội LIVENTO sẽ hướng
                  dẫn trong quá trình triển khai.
                </p>
              </header>
              {comparisonGroups.map(([groupKey, groupDefinitions], groupIndex) => (
                <details className="comparison-group" open={groupIndex < 3} key={groupKey}>
                  <summary>
                    {groupLabels[groupKey] || groupKey}
                    <ChevronDown size={17} />
                  </summary>
                  <div className="comparison-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Quyền lợi</th>
                          {plans.map((plan) => (
                            <th scope="col" key={plan.code}>
                              {plan.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {groupDefinitions.map((definition) => (
                          <tr key={definition.key}>
                            <th scope="row">
                              <span>
                                {definition.key === "ai_kol_minutes"
                                  ? "Credit kèm theo"
                                  : definition.label}
                              </span>
                              <small>
                                {definition.key === "ai_kol_minutes"
                                  ? creditConversionText
                                  : definition.description}
                              </small>
                            </th>
                            {plans.map((plan) => (
                              <td key={`${definition.key}-${plan.code}`}>
                                {definition.key === "ai_kol_minutes"
                                  ? plan.code === "free"
                                    ? "Mô phỏng"
                                    : `${formatCreditAmount(plan.live_credit_minutes)} credit`
                                  : formatEntitlement(plan, definition)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              ))}
            </section>
          </>
        )}
        <TopupPacks />
      </div>
    </section>
  );
}
