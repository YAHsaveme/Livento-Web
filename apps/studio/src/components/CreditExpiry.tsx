import { useEffect, useState } from "react";
import { formatCredit } from "@livento/web-contract";
import type { LiveCreditSummary } from "../types";
import { creditExpiryText } from "./creditExpiryText";

export function CreditExpiry({ summary, now }: { summary: LiveCreditSummary; now?: number }) {
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    if (now !== undefined) return;
    const timer = window.setInterval(() => setClock(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [now]);
  const expiry = creditExpiryText(summary, now ?? clock);
  return (
    <div>
      {expiry && (
        <p>
          Còn {formatCredit(summary.balance_ms)} phút. {expiry.text}
        </p>
      )}
      {expiry?.soon && (
        <p role="status">Có phút sắp hết hạn trong 24 giờ. Phút hết hạn không được hoàn tiền.</p>
      )}
      {!!summary.lots?.length && (
        <ul aria-label="Các lô phút còn lại">
          {summary.lots.map((lot) => (
            <li key={lot.id}>
              {formatCredit(lot.remaining_ms)} phút ·{" "}
              {lot.expires_at
                ? `Hết hạn ${new Date(lot.expires_at).toLocaleString("vi-VN")}`
                : "Không hết hạn"}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
