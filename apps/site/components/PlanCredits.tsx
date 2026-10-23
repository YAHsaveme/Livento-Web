"use client";

import { useEffect, useState } from "react";
import { creditConversionText, formatCreditAmount } from "@livento/web-contract";

type Plan = {
  code: string;
  name: string;
  live_credit_minutes?: number;
  amount_vnd: number;
  checkout_enabled: boolean;
};

export function PlanCredits() {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/v1/customer/plans", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("catalog");
        const body = await response.json();
        const data: unknown = Array.isArray(body) ? body : body.data;
        if (
          !Array.isArray(data) ||
          !data.every(
            (item) =>
              typeof item.code === "string" &&
              typeof item.name === "string" &&
              Number.isFinite(item.amount_vnd),
          )
        )
          throw new Error("catalog");
        if (!controller.signal.aborted) setPlans(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  return (
    <div className="plan-credits">
      <p>{creditConversionText}</p>
      {!plans && !failed && <p role="status">Đang tải bảng giá…</p>}
      {failed && (
        <p>
          Bảng giá đang được cập nhật. <a href="/lien-he">Liên hệ hỗ trợ</a>
        </p>
      )}
      {plans && (
        <ul>
          {plans.map((plan) => (
            <li key={plan.code}>
              <strong>{plan.name}</strong>
              {" · "}
              {plan.code === "free"
                ? "Mô phỏng"
                : `${formatCreditAmount(plan.live_credit_minutes)} credit`}
              {" · "}
              {new Intl.NumberFormat("vi-VN", {
                style: "currency",
                currency: "VND",
                maximumFractionDigits: 0,
              }).format(plan.amount_vnd)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
