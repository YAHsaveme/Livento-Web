import { CheckCircle2, MessageSquareText, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import {
  isCustomerFeedbackInputValid,
  type CustomerFeedbackCategory,
  type CustomerFeedbackInput,
} from "../api/customerFeedback";
import "./CustomerFeedbackDialog.scss";

const categoryLabels: Array<{ value: CustomerFeedbackCategory; label: string }> = [
  { value: "usability", label: "Dễ sử dụng" },
  { value: "product", label: "Sản phẩm LIVENTO" },
  { value: "livestream", label: "Livestream" },
  { value: "ai_quality", label: "Chất lượng người dẫn AI" },
  { value: "billing", label: "Thanh toán & gói dịch vụ" },
  { value: "support", label: "Hỗ trợ" },
  { value: "other", label: "Khác" },
];

export function CustomerFeedbackDialog({
  open,
  tenantID,
  onClose,
}: {
  open: boolean;
  tenantID: string;
  onClose: () => void;
}) {
  const [category, setCategory] = useState<CustomerFeedbackCategory>("usability");
  const [rating, setRating] = useState<number | undefined>(undefined);
  const [message, setMessage] = useState("");
  const [allowFollowUp, setAllowFollowUp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const savingRef = useRef(saving);
  onCloseRef.current = onClose;
  savingRef.current = saving;

  const input = useMemo<CustomerFeedbackInput>(
    () => ({ category, rating, message, allow_follow_up: allowFollowUp }),
    [allowFollowUp, category, message, rating],
  );
  const valid = Boolean(tenantID) && isCustomerFeedbackInputValid(input);
  const messageLength = Array.from(message.trim()).length;

  useEffect(() => {
    if (!open) return;
    setCategory("usability");
    setRating(undefined);
    setMessage("");
    setAllowFollowUp(false);
    setSaving(false);
    setSubmitted(false);
    setError("");
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusableSelector =
      'button:not([disabled]), select:not([disabled]), textarea:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';
    const focusFrame = window.requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      const first = dialog?.querySelector<HTMLElement>(focusableSelector);
      (first ?? dialog)?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      const dialog = dialogRef.current;
      if (event.key === "Escape") {
        if (savingRef.current) return;
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector)).filter(
        (element) => !element.hasAttribute("disabled"),
      );
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  const submit = async () => {
    if (!valid || saving) return;
    setSaving(true);
    setError("");
    try {
      await api.submitCustomerFeedback(tenantID, input);
      setSubmitted(true);
    } catch {
      setError("LIVENTO chưa thể nhận phản hồi lúc này. Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="feedback-dialog-overlay" role="presentation">
      <section
        ref={dialogRef}
        className="feedback-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-feedback-title"
        tabIndex={-1}
      >
        <button
          className="feedback-dialog-close"
          type="button"
          onClick={() => {
            if (!saving) onClose();
          }}
          disabled={saving}
          aria-label="Đóng"
        >
          <X size={19} />
        </button>

        {submitted ? (
          <div className="feedback-dialog-success" role="status">
            <span className="feedback-dialog-icon" aria-hidden="true">
              <CheckCircle2 size={24} />
            </span>
            <h2 id="customer-feedback-title">Cảm ơn bạn đã góp ý</h2>
            <p>
              LIVENTO đã nhận phản hồi. Ý kiến của bạn giúp chúng tôi làm Studio dễ dùng và hữu ích
              hơn.
            </p>
            <button className="feedback-primary-button" type="button" onClick={onClose}>
              Hoàn tất
            </button>
          </div>
        ) : (
          <>
            <div className="feedback-dialog-heading">
              <span className="feedback-dialog-icon" aria-hidden="true">
                <MessageSquareText size={22} />
              </span>
              <div>
                <p className="feedback-dialog-eyebrow">GÓP Ý NHANH</p>
                <h2 id="customer-feedback-title">LIVENTO có thể làm tốt hơn ở điểm nào?</h2>
                <p>
                  Chia sẻ ngắn gọn trải nghiệm của bạn. Không cần nhập lại email hay số điện thoại.
                </p>
              </div>
            </div>

            <div className="feedback-dialog-form">
              <label>
                <span>Chủ đề</span>
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value as CustomerFeedbackCategory)}
                >
                  {categoryLabels.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span>
                  Đánh giá <small>không bắt buộc</small>
                </span>
                <select
                  value={rating ?? ""}
                  onChange={(event) =>
                    setRating(event.target.value ? Number(event.target.value) : undefined)
                  }
                >
                  <option value="">Không chọn</option>
                  <option value="5">5 - Rất hài lòng</option>
                  <option value="4">4 - Hài lòng</option>
                  <option value="3">3 - Bình thường</option>
                  <option value="2">2 - Chưa hài lòng</option>
                  <option value="1">1 - Không hài lòng</option>
                </select>
              </label>

              <label className="feedback-message-field">
                <span>Ý kiến của bạn</span>
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Ví dụ: Tôi muốn tạo phiên livestream nhanh hơn và dễ tìm phần chọn sản phẩm."
                  maxLength={4000}
                />
                <small className={messageLength > 4000 ? "is-error" : ""}>
                  {messageLength}/4000 ký tự
                </small>
              </label>

              <label className="feedback-follow-up">
                <input
                  type="checkbox"
                  checked={allowFollowUp}
                  onChange={(event) => setAllowFollowUp(event.target.checked)}
                />
                <span>Cho phép LIVENTO liên hệ lại về phản hồi này</span>
              </label>

              {error ? (
                <p className="feedback-dialog-error" role="alert">
                  {error}
                </p>
              ) : null}
            </div>

            <div className="feedback-dialog-actions">
              <button
                className="feedback-secondary-button"
                type="button"
                onClick={onClose}
                disabled={saving}
              >
                Để sau
              </button>
              <button
                className="feedback-primary-button"
                type="button"
                onClick={() => void submit()}
                disabled={!valid || saving}
              >
                {saving ? "Đang gửi…" : "Gửi góp ý"}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
