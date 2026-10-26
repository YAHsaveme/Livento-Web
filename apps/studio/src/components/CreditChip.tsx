import { useEffect, useId, useRef, useState } from "react";
import { CreditExpiry } from "./CreditExpiry";
import { Coins, TriangleAlert, X } from "lucide-react";
import { creditConversionText, formatCredit } from "@livento/web-contract";
import type { LiveCreditState } from "../types";
import { creditPresentation, shouldRestoreFocus, spokenCredit } from "./creditState";

export function CreditChip({
  state,
  workspaceName,
  free = false,
  onRetry,
  onNavigate,
  updatedAt,
}: {
  state: LiveCreditState;
  workspaceName: string;
  free?: boolean;
  onRetry: () => void;
  onNavigate: (target: "topup" | "history") => void;
  updatedAt?: string;
}) {
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  const restoringFocus = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const view = creditPresentation(state);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const expiry = state.kind === "ready" ? state.summary.nearest_expires_at : null;
  const expiring = !!expiry && Date.parse(expiry) > now && Date.parse(expiry) - now <= 86400000;
  const close = (restore = false) => {
    pinned.current = false;
    setOpen(false);
    if (restore) {
      restoringFocus.current = true;
      trigger.current?.focus();
      restoringFocus.current = false;
    }
  };
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        close(shouldRestoreFocus(event.target, root.current?.contains(document.activeElement)));
      }
    };
    document.addEventListener("pointerdown", outside);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div
      ref={root}
      className={`credit-control credit-${view.tone}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!pinned.current && !root.current?.contains(document.activeElement)) setOpen(false);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          close(true);
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="credit-chip"
        aria-expanded={open}
        aria-controls={id}
        aria-haspopup="dialog"
        aria-label={
          view.tone === "loading"
            ? view.message
            : view.amount === "—"
              ? `${view.message}. Mở chi tiết credit`
              : `Số dư ${spokenCredit(view.amount)} phút. Mở chi tiết`
        }
        onFocus={() => {
          if (!restoringFocus.current) setOpen(true);
        }}
        onClick={() => {
          if (pinned.current) close();
          else {
            pinned.current = true;
            setOpen(true);
          }
        }}
      >
        <Coins size={19} aria-hidden="true" />
        {view.tone === "loading" ? (
          <span className="credit-skeleton" aria-hidden="true" />
        ) : (
          <span>{view.amount === "—" ? view.amount : `${view.amount} phút`}</span>
        )}
        {(view.tone === "low" || view.tone === "empty" || expiring) && (
          <TriangleAlert size={13} aria-hidden="true" />
        )}
      </button>
      {open && (
        <div id={id} role="dialog" aria-label="Credit" className="credit-popover">
          <div className="credit-popover-heading">
            <strong>Credit</strong>
            <button type="button" aria-label="Đóng chi tiết credit" onClick={() => close(true)}>
              <X size={18} />
            </button>
          </div>
          {view.tone === "loading" ? (
            <p role="status">{view.message}</p>
          ) : (
            <>
              <p className="credit-amount">
                {view.amount}
                {view.amount !== "—" && <small> credit</small>}
              </p>
              <p className="credit-message">{view.message}</p>
              {view.tone === "error" && (
                <button type="button" onClick={onRetry}>
                  Thử lại
                </button>
              )}
            </>
          )}
          {state.kind === "ready" && <CreditExpiry summary={state.summary} now={now} />}
          <p>{creditConversionText}</p>
          <p className="credit-workspace">Dùng chung trong {workspaceName}</p>
          {updatedAt && state.kind === "ready" && (
            <p className="credit-workspace">
              Cập nhật lúc {new Date(updatedAt).toLocaleTimeString("vi-VN")}
            </p>
          )}
          {free && <p>Dùng thử 10 phút do quản trị cấp, mặc định có hạn 14 ngày.</p>}
          {state.kind === "ready" &&
            state.summary.outstanding_lease_ms !== null &&
            state.summary.outstanding_lease_ms > 0 && (
              <p>
                Đang giữ cho phiên: {formatCredit(state.summary.outstanding_lease_ms)} credit. Chưa
                phải đã dùng.
              </p>
            )}
          <div className="credit-links">
            <button
              type="button"
              onClick={() => {
                close(true);
                onNavigate("topup");
              }}
            >
              Nạp thêm
            </button>
            <button
              type="button"
              onClick={() => {
                close(true);
                onNavigate("history");
              }}
            >
              Lịch sử
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
