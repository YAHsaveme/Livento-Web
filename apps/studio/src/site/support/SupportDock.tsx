import { liventoBrand } from "@livento/web-contract";
import { BookOpen, Mail, PhoneCall } from "lucide-react";
import { SupportChat } from "./SupportChat";

const { email, hotlineHref, hotlineLabel } = liventoBrand.support;

export function SupportDock() {
  return (
    <div className="support-dock" aria-label="Kênh tư vấn LIVENTO">
      <SupportChat />
      <a
        className="email-contact-button"
        href="/tro-giup"
        aria-label="Trung tâm trợ giúp"
        title="Trung tâm trợ giúp"
      >
        <BookOpen size={20} aria-hidden="true" />
        <small>Hướng dẫn sử dụng</small>
      </a>
      <a
        className="email-contact-button"
        href={`mailto:${email}`}
        aria-label={`Gửi email đến LIVENTO ${email}`}
        title={`Email ${email}`}
        data-contact-channel="email"
      >
        <Mail size={20} aria-hidden="true" />
        <small>{email}</small>
      </a>
      <a
        className="hotline-contact-button"
        href={hotlineHref}
        aria-label={`Gọi Hotline LIVENTO ${hotlineLabel}`}
        title={`Gọi Hotline ${hotlineLabel}`}
        data-contact-channel="hotline"
      >
        <PhoneCall size={20} aria-hidden="true" />
        <small>Hotline {hotlineLabel}</small>
      </a>
    </div>
  );
}
