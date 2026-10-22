import { liventoBrand } from "@livento/web-contract";
import { BookOpen, Mail, PhoneCall } from "lucide-react";
import Link from "next/link";

export function SupportDock() {
  return (
    <aside className="support-dock" aria-label="Kênh hỗ trợ LIVENTO">
      <Link href="/tro-giup" aria-label="Trung tâm trợ giúp">
        <BookOpen size={19} aria-hidden="true" />
        <span>Hướng dẫn</span>
      </Link>
      <a
        href={`mailto:${liventoBrand.support.email}`}
        aria-label={`Gửi email đến ${liventoBrand.support.email}`}
      >
        <Mail size={19} aria-hidden="true" />
        <span>Email</span>
      </a>
      <a
        href={liventoBrand.support.hotlineHref}
        aria-label={`Gọi Hotline ${liventoBrand.support.hotlineLabel}`}
      >
        <PhoneCall size={19} aria-hidden="true" />
        <span>Hotline</span>
      </a>
    </aside>
  );
}
