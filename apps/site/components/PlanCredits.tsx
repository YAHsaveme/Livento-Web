"use client";

import { useEffect, useRef, useState } from "react";
import {
  commonValidityDays,
  fromPrice,
  groupPlans,
  planRetailPrice,
} from "@livento/web-contract/plan-pricing";
import { migrationHref } from "@/lib/legacy";
import { deadlineRead, parsePlans, type PublicPlan } from "@/lib/publicReads";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)}đ`;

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

// Prices come from the public customer API (the same source as Studio); the plan blocks, gifts and struck-through
// retail prices come from the shared @livento/web-contract/plan-pricing, so Studio and this page cannot drift.
export function PlanCredits() {
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const statusRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let active = true;
    const request = deadlineRead(async (signal) => {
      const response = await fetch("/api/v1/customer/plans", {
        signal,
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error(String(response.status));
      return parsePlans(await response.json());
    });
    void request.promise
      .then((items) => {
        if (!active) return;
        setPlans(items);
        setState("ready");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
      request.cancel();
    };
  }, [attempt]);

  const groups = state === "ready" ? groupPlans(plans) : [];
  const days = commonValidityDays(groups.flatMap((group) => group.items.map((view) => view.plan)));

  return (
    <div className="pricing-plans" aria-busy={state === "loading"}>
      <p ref={statusRef} role="status" tabIndex={-1}>
        {state === "loading" ? "Đang tải bảng giá…" : ""}
        {state === "ready" && days !== null
          ? `Mỗi gói dùng trong ${days} ngày kể từ ngày mua.`
          : ""}
      </p>
      {state === "error" && (
        <div role="alert">
          <p>Chưa tải được bảng giá. Vui lòng thử lại.</p>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => {
              setState("loading");
              setAttempt((value) => value + 1);
              statusRef.current?.focus();
            }}
          >
            Thử lại
          </button>
        </div>
      )}
      {state === "ready" && groups.length === 0 && (
        <p>
          Bảng giá mới đang được cập nhật. <a href={migrationHref("/lien-he")}>Liên hệ hỗ trợ</a>
        </p>
      )}
      {groups.length > 1 && (
        <nav className="pricing-plans__choices" aria-label="Chọn nhu cầu">
          {groups.map((group) => (
            <a key={group.id} className="pricing-plans__choice" href={`#goi-${group.id}`}>
              <strong>{choiceTitles[group.id]}</strong>
              <span>{choiceNotes[group.id]}</span>
              <em>từ {money(fromPrice(group.items))}</em>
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
            {group.items.map(({ plan, badge, featured, lines }) => {
              const was = planRetailPrice(plan);
              return (
                <article
                  className={featured ? "pricing-plans__card is-featured" : "pricing-plans__card"}
                  key={plan.code}
                >
                  {badge && <span className="pricing-plans__badge">{badge}</span>}
                  <h4>{plan.name}</h4>
                  <p className="pricing-plans__price">
                    {was !== null && (
                      <s className="pricing-plans__was">
                        <span className="pricing-plans__sr">Giá gốc </span>
                        {money(was)}
                      </s>
                    )}
                    {money(plan.amount_vnd)}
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
                      featured
                        ? "site-button site-button-primary"
                        : "site-button site-button-outline"
                    }
                    aria-label={`Chọn gói ${plan.name}`}
                    href={migrationHref(`/thanh-toan?plan=${encodeURIComponent(plan.code)}`)}
                  >
                    Chọn gói
                  </a>
                </article>
              );
            })}
          </div>
        </section>
      ))}
      {groups.length > 0 && <p>Phần hết hạn không hoàn tiền.</p>}
    </div>
  );
}
