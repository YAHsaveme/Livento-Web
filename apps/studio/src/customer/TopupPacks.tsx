import { useEffect, useState } from "react";
import { customerApi } from "./api";
import { minutesLabel } from "./billingText";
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
        if (active)
          setPacks(items.filter((item) => item.checkout_enabled && item.product_kind === "topup"));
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
    <section id="nap-them-phut" aria-labelledby="topup-title">
      <h3 id="topup-title">Nạp thêm phút</h3>
      <p>
        Chỉ cộng thời gian live, không thay đổi gói đang dùng. Phút được cộng sau khi thanh toán
        được xác nhận.
      </p>
      {loading && <p role="status">Đang tải gói nạp thêm phút…</p>}
      {error && (
        <p role="alert">
          Chưa tải được gói nạp.{" "}
          <button type="button" onClick={() => setAttempt((value) => value + 1)}>
            Thử lại
          </button>
        </p>
      )}
      {!loading && !error && packs.length === 0 && (
        <p>
          Chưa có gói nạp đang mở bán. <a href="/lien-he">Liên hệ hỗ trợ</a>
        </p>
      )}
      <div className="pricing-grid">
        {packs.map((pack) => (
          <article className="pricing-card" key={pack.code}>
            <h4>{pack.name}</h4>
            <p>{pack.description}</p>
            <strong>
              {minutesLabel(pack.live_credit_minutes || 0)} · {formatVND(pack.amount_vnd)}
            </strong>
            <a
              className="site-button site-button-primary"
              href={`/thanh-toan?plan=${encodeURIComponent(pack.code)}${workspace ? `&workspace=${encodeURIComponent(workspace)}` : ""}`}
            >
              Nạp thêm phút — {pack.name}
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
