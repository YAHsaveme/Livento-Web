import { useEffect, useState } from "react";
import { customerApi } from "./api";
import { packValidityText } from "./billingText";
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
          setPacks(
            items.filter(
              (item) =>
                item.checkout_enabled &&
                item.product_kind === "topup" &&
                ["day-30m", "day-60m", "week-420m", "month-1800m"].includes(item.code),
            ),
          );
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
      <p>
        1 credit = 1 phút live. Mỗi gói có hạn riêng, tính từ lúc thanh toán thành công. Phút còn dư
        hết hạn cùng gói, không cộng dồn và không hoàn tiền.
      </p>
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
        <p>
          Bảng giá mới đang được cập nhật. <a href="/lien-he">Liên hệ hỗ trợ</a>
        </p>
      )}
      <p>
        Dùng thử miễn phí: 10 phút, do quản trị cấp, mặc định có hạn 14 ngày kể từ lúc cấp. Không
        bán.
      </p>
      <div className="pricing-grid">
        {packs.map((pack) => (
          <article className="pricing-card" key={pack.code}>
            <h4>{pack.name}</h4>
            <p>{packValidityText(pack.credit_validity_seconds)}</p>

            <strong>
              {pack.live_credit_minutes?.toLocaleString("vi-VN")} phút ·{" "}
              {formatVND(pack.amount_vnd)}
            </strong>
            <a
              className="site-button site-button-primary"
              href={`/thanh-toan?plan=${encodeURIComponent(pack.code)}${workspace ? `&workspace=${encodeURIComponent(workspace)}` : ""}`}
            >
              Mua gói
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
