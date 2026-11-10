import { useEffect, useState } from "react";
import { customerApi } from "./api";
import { formatVND } from "./format";
import { commonValidityDays, fromPrice, groupPlans, planRetailPrice } from "./planPricing";
import type { ServicePlan } from "./types";

const choiceNotes: Record<string, string> = {
  combo: "Live + ảnh + video",
  live: "AI dẫn live thay bạn",
  photo: "Ảnh đẹp để đăng bán",
  video: "Video 15 giây",
};
const choiceTitles: Record<string, string> = {
  combo: "Đủ bộ",
  live: "AI livestream",
  photo: "Ảnh sản phẩm",
  video: "Video quảng cáo",
};

const steps = ["Gửi ảnh và yêu cầu", "Team Livento làm", "Tải kết quả về"];

const faq = [
  [
    "Số lượt ảnh và video dùng thế nào?",
    "Mỗi ảnh hoặc video đặt làm dùng 1 lượt tương ứng. Lượt ảnh và lượt video tính riêng.",
  ],
  [
    "Mua thêm gói có mất số cũ không?",
    "Không. Số còn lại được cộng dồn, phần sắp hết hạn dùng trước.",
  ],
  [
    "Bao lâu nhận được kết quả?",
    "Ảnh (tối đa 10 ảnh mỗi đơn): trong 24 giờ. 1–2 video: trong 48 giờ. Từ 3 video: trong 72 giờ (giờ làm việc).",
  ],
  [
    "Kết quả bị lỗi thì sao?",
    "Mỗi đơn được sửa miễn phí 1 lần với lỗi khách quan, trong 7 ngày sau khi nhận.",
  ],
];

export function checkoutHref(code: string, workspace: string): string {
  return `/thanh-toan?plan=${encodeURIComponent(code)}${workspace ? `&workspace=${encodeURIComponent(workspace)}` : ""}`;
}

/** The pricing page body: four blocks of plans, read from the customer API. */
export function PricingPlans({ tenantID = "" }: { tenantID?: string }) {
  const [plans, setPlans] = useState<ServicePlan[]>([]);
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
      .listPlans()
      .then((items) => {
        if (active) setPlans(items);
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

  const groups = groupPlans(plans);
  const days = commonValidityDays(groups.flatMap((group) => group.items.map((view) => view.plan)));
  return (
    // The id is an old in-page anchor that Studio links still point at.
    <div className="pricing-plans" id="nap-them-credit" aria-busy={loading}>
      {days !== null && (
        <p className="pricing-plans__validity">Mỗi gói dùng trong {days} ngày kể từ ngày mua.</p>
      )}
      {loading && <p role="status">Đang tải bảng giá…</p>}
      {error && (
        <p role="alert">
          Chưa tải được bảng giá.{" "}
          <button type="button" onClick={() => setAttempt((value) => value + 1)}>
            Thử lại
          </button>
        </p>
      )}
      {!loading && !error && groups.length === 0 && (
        <p role="status">
          Bảng giá mới đang được cập nhật. <a href="/lien-he">Liên hệ hỗ trợ</a>
        </p>
      )}
      {groups.length > 1 && (
        <nav className="pricing-plans__choices" aria-label="Chọn nhu cầu">
          {groups.map((group) => (
            <a key={group.id} className="pricing-plans__choice" href={`#goi-${group.id}`}>
              <strong>{choiceTitles[group.id]}</strong>
              <span>{choiceNotes[group.id]}</span>
              <em>từ {formatVND(fromPrice(group.items))}</em>
            </a>
          ))}
        </nav>
      )}
      {groups.map((group) => (
        <section
          className="pricing-plans__block"
          id={`goi-${group.id}`}
          key={group.id}
          aria-labelledby={`goi-${group.id}-title`}
        >
          <div className="pricing-plans__head">
            <h3 id={`goi-${group.id}-title`}>{group.title}</h3>
            {group.note && <p>{group.note}</p>}
          </div>
          <div className="pricing-plans__cards" data-count={group.items.length}>
            {group.items.map(({ plan, badge, featured, lines }) => (
              <article
                className={featured ? "pricing-plans__card is-featured" : "pricing-plans__card"}
                key={plan.code}
              >
                {badge && <span className="pricing-plans__badge">{badge}</span>}
                <h4>{plan.name}</h4>
                <p className="pricing-plans__price">
                  {planRetailPrice(plan) !== null && (
                    <s className="pricing-plans__was">
                      <span className="pricing-plans__sr">Giá gốc </span>
                      {formatVND(planRetailPrice(plan) as number)}
                    </s>
                  )}
                  {formatVND(plan.amount_vnd)}
                </p>
                <ul className="pricing-plans__items">
                  {lines.map((line) => (
                    <li key={line.text} className={line.gift ? "is-gift" : undefined}>
                      {line.text}
                    </li>
                  ))}
                </ul>
                <a
                  className={
                    featured ? "site-button site-button-primary" : "site-button site-button-outline"
                  }
                  aria-label={`Chọn gói ${plan.name}`}
                  href={checkoutHref(plan.code, workspace)}
                >
                  Chọn gói
                </a>
              </article>
            ))}
          </div>
        </section>
      ))}
      {groups.length > 0 && (
        <>
          <section className="pricing-plans__block" aria-labelledby="dat-anh-video-title">
            <div className="pricing-plans__head">
              <h3 id="dat-anh-video-title">Cách đặt ảnh, video</h3>
            </div>
            <ol className="pricing-plans__steps">
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </section>
          <section className="pricing-plans__block" aria-labelledby="hoi-dap-gia-title">
            <div className="pricing-plans__head">
              <h3 id="hoi-dap-gia-title">Câu hỏi thường gặp</h3>
            </div>
            {faq.map(([question, answer]) => (
              <details className="pricing-plans__faq" key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
