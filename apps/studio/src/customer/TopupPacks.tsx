import { trialPolicyText } from "@livento/web-contract";
import { useEffect, useState } from "react";
import { customerApi } from "./api";
import { availableTopupPacks, packValidityText } from "./billingText";
import { formatVND } from "./format";
import type { ServicePlan } from "./types";

export function TopupPacks({ tenantID = "" }: { tenantID?: string }) {
  const [packs, setPacks] = useState<ServicePlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const workspace =
    tenantID ||
    new URLSearchParams(window.location.search).get("workspace") ||
    window.sessionStorage.getItem("livento.studio.workspace") ||
    "";
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    void customerApi
      .listTopups()
      .then((items) => {
        if (active) setPacks(availableTopupPacks(items));
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  return (
    <section id="nap-them-credit" aria-labelledby="topup-title">
      <span id="nap-them-phut" aria-hidden="true" />
      <h3 id="topup-title">Mua phút livestream</h3>
      <p>Kiểm tra số phút, giá, hạn dùng và quyền lợi của từng gói trước khi thanh toán.</p>
      {loading && <p role="status">Đang tải gói nạp thêm credit…</p>}
      {error && (
        <p role="alert">
          Chưa tải được gói nạp.{" "}
          <button type="button" onClick={() => setAttempt((value) => value + 1)}>
            Thử lại
          </button>
        </p>
      )}
      {!loading && !error && packs.length === 0 && (
        <p role="status">
          Bảng giá mới đang được cập nhật. <a href="/lien-he">Liên hệ hỗ trợ</a>
        </p>
      )}
      <p>Mỗi gói có hạn riêng, không cộng dồn, không hoàn tiền.</p>
      <p>{trialPolicyText}</p>
      <div className="pricing-grid" aria-busy={loading}>
        {!loading &&
          !error &&
          packs.map((pack) => (
            <article
              className={pack.featured ? "pricing-card featured" : "pricing-card"}
              data-featured={pack.featured || undefined}
              key={pack.code}
            >
              {pack.badge?.trim() && <p className="pricing-label">{pack.badge}</p>}
              <h4>{pack.name}</h4>
              {pack.description?.trim() && (
                <p className="pricing-card-description">{pack.description}</p>
              )}
              <p>{packValidityText(pack.credit_validity_seconds)}</p>

              <strong className="pricing-price">
                {pack.live_credit_minutes?.toLocaleString("vi-VN")} phút ·{" "}
                {formatVND(pack.amount_vnd)}
              </strong>
              {pack.original_amount_vnd > 0 && (
                <p>
                  Giá gốc: <del>{formatVND(pack.original_amount_vnd)}</del>
                </p>
              )}
              {pack.discount_amount_vnd > 0 && (
                <p className="pricing-discount">Giảm {formatVND(pack.discount_amount_vnd)}</p>
              )}
              {pack.discount_percent > 0 && (
                <p className="pricing-discount">
                  Giảm {pack.discount_percent.toLocaleString("vi-VN")}%
                </p>
              )}
              {pack.value_note?.trim() && <p className="pricing-value-note">{pack.value_note}</p>}
              {!!pack.features?.length && (
                <ul className="pricing-highlights">
                  {pack.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
              )}
              {pack.benefit_groups?.map((group) => (
                <div className="pricing-benefit-group" key={group.title}>
                  <h5>{group.title}</h5>
                  <ul>
                    {group.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
              <a
                aria-label={(pack.cta_label?.trim() || "Chọn gói") + ": " + pack.name}
                className="site-button site-button-primary"
                href={`/thanh-toan?plan=${encodeURIComponent(pack.code)}${workspace ? `&workspace=${encodeURIComponent(workspace)}` : ""}`}
              >
                {pack.cta_label?.trim() || "Chọn gói"}
              </a>
            </article>
          ))}
      </div>
    </section>
  );
}
