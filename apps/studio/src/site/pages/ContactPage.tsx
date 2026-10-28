import { liventoBrand } from "@livento/web-contract";
import { CheckCircle2, LoaderCircle, Mail, MessageSquareText, PhoneCall } from "lucide-react";
import { FormEvent, useState } from "react";
import { customerApi } from "../../customer/api";
import type { InquiryInput } from "../../customer/types";
import { SiteFrame } from "../components/SiteFrame";
import { useDocumentTitle } from "../useDocumentTitle";

const {
  email: contactEmail,
  hotlineHref: hotlineURL,
  hotlineLabel: hotlinePhone,
} = liventoBrand.support;

const initialForm: InquiryInput = {
  full_name: "",
  email: "",
  phone: "",
  company: "",
  topic: "Tư vấn triển khai LIVENTO",
  message: "",
  source: "website",
};

export function ContactPage() {
  useDocumentTitle(
    "Liên hệ LIVENTO",
    "Gửi yêu cầu tư vấn Người dẫn AI livestream đến đội ngũ LIVENTO.",
  );
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");

  function update(field: keyof InquiryInput, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const inquiry = await customerApi.createInquiry(form);
      setReference(inquiry.id);
      setForm(initialForm);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Chưa thể gửi yêu cầu. Vui lòng thử lại.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <SiteFrame>
      <section className="contact-page">
        <div className="site-container contact-layout">
          <div className="contact-intro">
            <span className="site-eyebrow">Kết nối với LIVENTO</span>
            <h1>Trao đổi bài toán livestream của doanh nghiệp bạn</h1>
            <p>
              Chia sẻ mục tiêu bán hàng và kế hoạch Facebook Live của bạn. Đội LIVENTO sẽ tư vấn
              phương án phù hợp và không bao giờ yêu cầu mật khẩu, mã xác nhận hoặc thông tin thẻ.
            </p>
            <div className="contact-channels">
              <div>
                <MessageSquareText size={20} />
                <span>
                  <strong>Trung tâm trợ giúp</strong>
                  <small>Xem hướng dẫn và cách liên hệ bằng nút Trợ giúp</small>
                </span>
              </div>
              <a href={hotlineURL} aria-label={`Gọi Hotline LIVENTO ${hotlinePhone}`}>
                <PhoneCall size={20} aria-hidden="true" />
                <span>
                  <strong>Hotline</strong>
                  <small>{hotlinePhone} - Gọi trực tiếp đội LIVENTO</small>
                </span>
              </a>
              <a
                href={`mailto:${contactEmail}`}
                aria-label={`Gửi email đến LIVENTO ${contactEmail}`}
              >
                <Mail size={20} aria-hidden="true" />
                <span>
                  <strong>Email</strong>
                  <small>{contactEmail}</small>
                </span>
              </a>
              <div>
                <PhoneCall size={20} />
                <span>
                  <strong>Hẹn trao đổi</strong>
                  <small>Để lại số điện thoại nếu bạn muốn được gọi lại</small>
                </span>
              </div>
            </div>
          </div>

          <form className="contact-form" onSubmit={submit} noValidate>
            <div className="contact-form-heading">
              <h2>Gửi yêu cầu</h2>
              <p>Các trường có dấu * là bắt buộc.</p>
            </div>
            <div className="contact-form-grid">
              <label>
                <span>Họ và tên *</span>
                <input
                  value={form.full_name}
                  onChange={(event) => update("full_name", event.target.value)}
                  maxLength={120}
                  autoComplete="name"
                  required
                />
              </label>
              <label>
                <span>Email công việc *</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => update("email", event.target.value)}
                  maxLength={254}
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                <span>Số điện thoại</span>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(event) => update("phone", event.target.value)}
                  maxLength={24}
                  autoComplete="tel"
                />
              </label>
              <label>
                <span>Doanh nghiệp</span>
                <input
                  value={form.company}
                  onChange={(event) => update("company", event.target.value)}
                  maxLength={160}
                  autoComplete="organization"
                />
              </label>
            </div>
            <label>
              <span>Chủ đề *</span>
              <select value={form.topic} onChange={(event) => update("topic", event.target.value)}>
                <option>Tư vấn triển khai LIVENTO</option>
                <option>Gói dịch vụ và thanh toán</option>
                <option>Tích hợp nền tảng livestream</option>
                <option>Hỗ trợ tài khoản</option>
                <option>Hợp tác doanh nghiệp</option>
              </select>
            </label>
            <label>
              <span>Nội dung *</span>
              <textarea
                value={form.message}
                onChange={(event) => update("message", event.target.value)}
                minLength={10}
                maxLength={4000}
                rows={7}
                placeholder="Mô tả quy mô đội ngũ, nền tảng muốn livestream và mục tiêu của bạn"
                required
              />
            </label>
            {error && (
              <div className="contact-form-error" role="alert">
                {error}
              </div>
            )}
            {reference && (
              <div className="contact-form-success" role="status">
                <CheckCircle2 size={18} />
                <span>
                  Yêu cầu đã được tiếp nhận. Mã đối chiếu: <strong>{reference}</strong>
                </span>
              </div>
            )}
            <button
              className="site-button site-button-primary site-button-large"
              type="submit"
              disabled={loading}
            >
              {loading ? (
                <>
                  <LoaderCircle className="spin" size={18} /> Đang gửi
                </>
              ) : (
                "Gửi yêu cầu tư vấn"
              )}
            </button>
          </form>
        </div>
      </section>
    </SiteFrame>
  );
}
