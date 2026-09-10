import { LoaderCircle, MessageCircle, Send, X } from "lucide-react";
import { FormEvent, useRef, useState } from "react";
import { customerApi } from "../../customer/api";
import type { SupportMessage } from "../../customer/types";

export function SupportChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [handoff, setHandoff] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  async function send(event: FormEvent) {
    event.preventDefault();
    const content = value.trim();
    if (content.length < 2 || loading) return;
    setValue("");
    setLoading(true);
    setError("");
    try {
      const session = started.current
        ? await customerApi.replyConversation(content)
        : await customerApi.startConversation(content);
      started.current = true;
      setMessages((current) => [...current, ...session.messages]);
      setHandoff(session.human_handoff_required);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Chưa thể gửi tin nhắn.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`support-chat${open ? " is-open" : ""}`}>
      {open && (
        <section className="support-chat-panel" aria-label="Trợ lý hỗ trợ LIVENTO">
          <header>
            <span>
              <strong>Trợ lý LIVENTO</strong>
              <small>Giải đáp nhanh trước khi gặp chuyên viên</small>
            </span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Đóng hỗ trợ">
              <X size={18} />
            </button>
          </header>
          <div className="support-chat-messages" aria-live="polite">
            {messages.length === 0 && (
              <div className="support-chat-intro">
                <MessageCircle size={22} />
                <strong>LIVENTO có thể giúp gì cho bạn?</strong>
                <p>
                  Hỏi về gói dịch vụ, cách bắt đầu hoặc tài khoản. Không cung cấp mật khẩu, mã OTP
                  hay thông tin thẻ.
                </p>
              </div>
            )}
            {messages.map((message) => (
              <div className={`support-message ${message.role}`} key={message.id}>
                <span>{message.role === "customer" ? "Bạn" : "LIVENTO"}</span>
                <p>{message.content}</p>
              </div>
            ))}
            {loading && (
              <div className="support-chat-loading">
                <LoaderCircle className="spin" size={16} /> Đang tìm câu trả lời phù hợp
              </div>
            )}
            {error && (
              <div className="support-chat-error" role="alert">
                {error}
              </div>
            )}
            {handoff && (
              <a className="support-chat-handoff" href="/lien-he">
                Chuyển sang chuyên viên tư vấn
              </a>
            )}
          </div>
          <form onSubmit={send}>
            <label htmlFor="support-message" className="sr-only">
              Tin nhắn hỗ trợ
            </label>
            <textarea
              id="support-message"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              maxLength={1500}
              rows={2}
              placeholder="Nhập câu hỏi của bạn"
            />
            <button
              type="submit"
              disabled={loading || value.trim().length < 2}
              aria-label="Gửi tin nhắn"
            >
              <Send size={18} />
            </button>
          </form>
        </section>
      )}
      <button
        className="support-chat-toggle"
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-label={open ? "Đóng trợ lý LIVENTO" : "Mở trợ lý LIVENTO"}
        title={open ? "Đóng trợ lý" : "Hỏi trợ lý LIVENTO"}
      >
        {open ? <X size={22} /> : <MessageCircle size={22} />}
      </button>
    </div>
  );
}
