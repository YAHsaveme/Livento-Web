"use client";

import { useEffect, useRef, useState } from "react";
import { trialPolicyText } from "@livento/web-contract";
import { migrationHref } from "@/lib/legacy";

import { deadlineRead, parseTopups, type TopupPack } from "@/lib/publicReads";

const number = new Intl.NumberFormat("vi-VN");

// Prices and validity come from the customer API (same source as Studio); never hard-code them here.
function validityText(seconds: number | null | undefined) {
  if (typeof seconds !== "number" || seconds <= 0 || !Number.isFinite(seconds))
    return "Hạn dùng theo thông tin gói thanh toán.";
  const hours = seconds / 3600;
  if (hours >= 48 && hours % 24 === 0) return `Có hạn ${number.format(hours / 24)} ngày`;
  return `Có hạn ${number.format(hours)} giờ`;
}

export function PlanCredits() {
  const [packs, setPacks] = useState<TopupPack[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  const statusRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let active = true;
    const request = deadlineRead(async (signal) => {
      const response = await fetch("/api/v1/customer/topups", {
        signal,
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error(String(response.status));
      return parseTopups(await response.json());
    });
    void request.promise
      .then((items) => {
        if (!active) return;
        setPacks(items);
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

  return (
    <div className="plan-credits">
      <p>Mỗi gói có hạn riêng, không cộng dồn, không hoàn tiền.</p>
      <p>{trialPolicyText}</p>
      <p ref={statusRef} className="pricing-status" role="status" tabIndex={-1}>
        {state === "loading"
          ? "Đang tải bảng giá…"
          : state === "error"
            ? "Chưa tải được bảng giá. Vui lòng thử lại."
            : "Đã tải bảng giá."}
      </p>
      {state === "error" && (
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
      )}
      {state === "ready" && packs.length === 0 && (
        <p>
          Bảng giá mới đang được cập nhật. <a href={migrationHref("/lien-he")}>Liên hệ hỗ trợ</a>
        </p>
      )}
      <div className="minute-pack-grid" aria-busy={state === "loading"}>
        {state === "loading" && (
          <div className="pricing-skeleton pricing-catalog-loading" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
        )}
        {state === "ready" &&
          packs.map((pack) => (
            <article
              className="minute-pack"
              key={pack.code}
              data-featured={pack.featured || undefined}
            >
              {pack.badge?.trim() && <p className="minute-pack-badge">{pack.badge}</p>}
              <h3>{pack.name}</h3>
              {pack.description?.trim() && <p>{pack.description}</p>}
              <p className="minute-pack-amount">
                {number.format(pack.live_credit_minutes)} <span>phút</span>
              </p>
              <strong className="minute-pack-price">{number.format(pack.amount_vnd)}đ</strong>
              {!!pack.original_amount_vnd && (
                <p>
                  Giá gốc: <s>{number.format(pack.original_amount_vnd)}đ</s>
                </p>
              )}
              {!!pack.discount_amount_vnd && <p>Giảm {number.format(pack.discount_amount_vnd)}đ</p>}
              {!!pack.discount_percent && <p>Giảm {number.format(pack.discount_percent)}%</p>}
              <p>{validityText(pack.credit_validity_seconds)}</p>
              {pack.value_note?.trim() && (
                <p className="minute-pack-value-note">{pack.value_note}</p>
              )}
              {!!pack.features?.length && (
                <ul>
                  {pack.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
              )}
              {pack.benefit_groups?.map((group) => (
                <div className="minute-pack-benefits" key={group.title}>
                  <h4>{group.title}</h4>
                  <ul>
                    {group.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
              <a
                className="button button-secondary"
                href={migrationHref("/thanh-toan?plan=" + encodeURIComponent(pack.code))}
                aria-label={(pack.cta_label?.trim() || "Chọn gói") + ": " + pack.name}
              >
                {pack.cta_label?.trim() || "Chọn gói"}
              </a>
            </article>
          ))}
      </div>
    </div>
  );
}
