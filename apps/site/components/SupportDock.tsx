"use client";

import { liventoBrand } from "@livento/web-contract";
import { ArrowUpRight, RotateCcw, Send, X } from "lucide-react";
import Image from "next/image";
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { replySupportConversation, startSupportConversation, type SupportMessage } from "@/lib/api";
import { migrationHref } from "@/lib/legacy";

const quickPrompts = [
  ["Cách bắt đầu", "Tôi cần làm gì để bắt đầu với LIVENTO?"],
  ["Gói phút", "Các gói phút của LIVENTO hoạt động như thế nào?"],
  ["Facebook Live", "LIVENTO hỗ trợ quy trình Facebook Live như thế nào?"],
  ["Tài khoản", "Tôi cần hỗ trợ về tài khoản LIVENTO."],
] as const;

function mergeMessages(current: SupportMessage[], incoming: SupportMessage[]) {
  const seen = new Set(current.map((message) => message.id));
  return [...current, ...incoming.filter((message) => !seen.has(message.id))];
}

export function SupportDock() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [handoff, setHandoff] = useState(false);
  const [lastAttempt, setLastAttempt] = useState("");
  const rootRef = useRef<HTMLElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const startedRef = useRef(false);

  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) setTimeout(() => launcherRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => textareaRef.current?.focus());
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    };
    const outside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open]);

  async function sendMessage(content: string) {
    const question = content.trim();
    if (question.length < 2 || loading) return;
    setLoading(true);
    setError("");
    setLastAttempt(question);
    setValue("");
    try {
      const session = startedRef.current
        ? await replySupportConversation(question)
        : await startSupportConversation(question);
      startedRef.current = true;
      setMessages((current) => mergeMessages(current, session.messages));
      setHandoff(session.human_handoff_required);
      setLastAttempt("");
    } catch (sendError) {
      setError(
        sendError instanceof Error ? sendError.message : "Chưa thể kết nối Trợ lý AI LIVENTO.",
      );
      setValue(question);
    } finally {
      setLoading(false);
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void sendMessage(value);
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(value);
    }
  };

  return (
    <aside
      ref={rootRef}
      className="support-dock support-dock-compact livento-assistant"
      aria-label="Trợ lý AI LIVENTO"
    >
      {open ? (
        <section
          id="livento-assistant-panel"
          className="assistant-panel"
          aria-labelledby="livento-assistant-title"
        >
          <header className="assistant-header">
            <Image
              src="/assets/livento/visual/assistant-orb-soft.webp"
              width="64"
              height="64"
              alt=""
              aria-hidden="true"
              loading="lazy"
            />
            <span>
              <strong id="livento-assistant-title">Trợ lý AI LIVENTO</strong>
              <small className="assistant-status">
                <i aria-hidden="true" /> Sẵn sàng hỗ trợ
              </small>
            </span>
            <button
              type="button"
              onClick={() => close(true)}
              aria-label="Thu nhỏ Trợ lý AI LIVENTO"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </header>

          <div className="assistant-messages" aria-live="polite" aria-relevant="additions text">
            {messages.length === 0 ? (
              <div className="assistant-intro">
                <p className="assistant-welcome">
                  Xin chào, tôi là Trợ lý AI LIVENTO. Tôi có thể hỗ trợ bạn bắt đầu, chọn gói phút,
                  Facebook Live và tài khoản.
                </p>
                <strong>Bạn muốn tìm hiểu điều gì?</strong>
                <p>Chọn một câu hỏi nhanh hoặc nhập nội dung bên dưới.</p>
                <div className="assistant-prompts" aria-label="Câu hỏi nhanh">
                  {quickPrompts.map(([label, question]) => (
                    <button
                      key={label}
                      type="button"
                      disabled={loading}
                      onClick={() => void sendMessage(question)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((message) => (
              <article className={`assistant-message is-${message.role}`} key={message.id}>
                <span>{message.role === "customer" ? "Bạn" : "LIVENTO"}</span>
                <p>{message.content}</p>
              </article>
            ))}

            {loading ? (
              <div className="assistant-typing" role="status">
                <span aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                Đang tìm câu trả lời phù hợp
              </div>
            ) : null}

            {error ? (
              <div className="assistant-error" role="alert">
                <p>{error}</p>
                <button type="button" onClick={() => void sendMessage(lastAttempt || value)}>
                  <RotateCcw size={16} aria-hidden="true" /> Thử lại
                </button>
              </div>
            ) : null}

            {handoff ? (
              <div className="assistant-handoff">
                <strong>Cần nhân viên hỗ trợ tiếp</strong>
                <p>
                  Trợ lý chưa thể xử lý đầy đủ yêu cầu này. Bạn có thể liên hệ trực tiếp với
                  LIVENTO.
                </p>
                <a href={migrationHref("/lien-he")}>
                  Gửi yêu cầu hỗ trợ <ArrowUpRight size={16} aria-hidden="true" />
                </a>
                <a href={`mailto:${liventoBrand.support.email}`}>Email LIVENTO</a>
              </div>
            ) : null}
          </div>

          <form className="assistant-composer" onSubmit={submit}>
            <label htmlFor="livento-assistant-message">Câu hỏi của bạn</label>
            <div>
              <textarea
                ref={textareaRef}
                id="livento-assistant-message"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                maxLength={1500}
                rows={2}
                placeholder="Nhập câu hỏi…"
                aria-describedby="livento-assistant-privacy"
              />
              <button
                type="submit"
                disabled={loading || value.trim().length < 2}
                aria-label="Gửi câu hỏi"
              >
                <Send size={19} aria-hidden="true" />
              </button>
            </div>
            <small id="livento-assistant-privacy">
              Không gửi mật khẩu, mã OTP hoặc thông tin thẻ.
            </small>
          </form>
        </section>
      ) : null}

      <button
        ref={launcherRef}
        className="assistant-launcher"
        type="button"
        aria-expanded={open}
        aria-controls="livento-assistant-panel"
        aria-label={open ? "Thu nhỏ Trợ lý AI LIVENTO" : "Mở Trợ lý AI LIVENTO"}
        onClick={() => (open ? close(true) : setOpen(true))}
      >
        <span className="assistant-launcher-ring" aria-hidden="true" />
        <Image
          src="/assets/livento/visual/assistant-orb-hero.webp"
          width="80"
          height="80"
          alt=""
          aria-hidden="true"
        />
        <span className="support-trigger-label">Trợ lý AI LIVENTO</span>
      </button>
    </aside>
  );
}
