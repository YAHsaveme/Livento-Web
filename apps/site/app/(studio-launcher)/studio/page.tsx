import { liventoBrand, routePaths } from "@livento/web-contract";
import { House, Mail, PhoneCall } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { AccountAccessGate } from "@/components/auth/AccountAccessGate";
import { ProjectLauncher } from "@/components/studio/ProjectLauncher";

export const metadata: Metadata = {
  title: "Mở dự án Studio",
  description: "Mở dự án đã lưu hoặc bắt đầu phiên Người dẫn AI mới trong LIVENTO Studio.",
};

export default function StudioLauncherPage() {
  return (
    <main className="studio-launcher-shell">
      <header className="launcher-topbar">
        <Brand />
        <nav aria-label="Điều hướng Studio">
          <Link className="launcher-home-link" href={routePaths.home}>
            <House size={18} aria-hidden="true" />
            <span>Trang chủ</span>
          </Link>
          <a
            className="launcher-support-link"
            href={`mailto:${liventoBrand.support.email}`}
            aria-label={`Gửi email đến ${liventoBrand.support.email}`}
            title={liventoBrand.support.email}
          >
            <Mail size={18} aria-hidden="true" />
          </a>
          <a
            className="launcher-support-link launcher-support-phone"
            href={liventoBrand.support.hotlineHref}
            aria-label={`Gọi Hotline ${liventoBrand.support.hotlineLabel}`}
            title={`Hotline ${liventoBrand.support.hotlineLabel}`}
          >
            <PhoneCall size={18} aria-hidden="true" />
          </a>
        </nav>
      </header>
      <AccountAccessGate>
        <ProjectLauncher />
      </AccountAccessGate>
    </main>
  );
}
