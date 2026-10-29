"use client";

import { useEffect, useState } from "react";
import { migrationHref } from "@/lib/legacy";

const number = new Intl.NumberFormat("vi-VN");

interface TopupPack {
  code: string;
  name: string;
  amount_vnd: number;
  live_credit_minutes?: number;
  credit_validity_seconds?: number | null;
  checkout_enabled?: boolean;
  product_kind?: string;
}

// Prices and validity come from the customer API (same source as Studio); never hard-code them here.
function validityText(seconds: number | null | undefined) {
  if (!seconds || !Number.isFinite(seconds)) return "Hạn dùng theo thông tin gói thanh toán.";
  const hours = seconds / 3600;
  if (hours >= 48 && hours % 24 === 0) return `Có hạn ${number.format(hours / 24)} ngày`;
  return `Có hạn ${number.format(hours)} giờ`;
}

export function PlanCredits() {
  const [packs, setPacks] = useState<TopupPack[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/customer/topups", { headers: { Accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const body = (await response.json()) as { success?: boolean; data?: TopupPack[] };
        // Same rule as Studio's CustomerApi: an unsuccessful or data-less envelope is an error, not an empty list.
        if (body.success === false || !Array.isArray(body.data)) throw new Error("bad envelope");
        const items = body.data;
        if (!active) return;
        setPacks(items.filter((item) => item.checkout_enabled && item.product_kind === "topup"));
        setState("ready");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <div className="plan-credits">
      {state === "loading" && <p role="status">Đang tải bảng giá…</p>}
      {state === "error" && (
        <p role="alert">
          Chưa tải được bảng giá.{" "}
          <button
            type="button"
            onClick={() => {
              setState("loading");
              setAttempt((value) => value + 1);
            }}
          >
            Thử lại
          </button>
        </p>
      )}
      {state === "ready" && packs.length === 0 && (
        <p>
          Bảng giá mới đang được cập nhật. <a href={migrationHref("/lien-he")}>Liên hệ hỗ trợ</a>
        </p>
      )}
      <div className="minute-pack-grid">
        {packs.map((pack) => (
          <article className="minute-pack" key={pack.code}>
            <h3>{pack.name}</h3>
            <p className="minute-pack-amount">
              {number.format(pack.live_credit_minutes ?? 0)} <span>phút</span>
            </p>
            <strong className="minute-pack-price">{number.format(pack.amount_vnd)}đ</strong>
            <p>{validityText(pack.credit_validity_seconds)}</p>
            <a
              className="button button-secondary"
              href={migrationHref("/thanh-toan?plan=" + encodeURIComponent(pack.code))}
              aria-label={"Chọn gói " + (pack.live_credit_minutes ?? 0) + " phút"}
            >
              Chọn {number.format(pack.live_credit_minutes ?? 0)} phút
            </a>
          </article>
        ))}
      </div>
      <p className="pricing-terms">
        Mỗi gói có hạn riêng từ lúc thanh toán thành công. Phút còn dư hết hạn cùng gói, không cộng
        dồn và không hoàn tiền. Dùng thử 10 phút do quản trị cấp, mặc định có hạn 14 ngày; không có
        thanh toán Free. Quyền lợi hiện có được giữ nguyên.
      </p>
    </div>
  );
}
