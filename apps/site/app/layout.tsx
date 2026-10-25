import type { Metadata } from "next";
import { headers } from "next/headers";
import "@livento/web-contract/tokens.scss";
import "./globals.scss";
import { WebAnalyticsConsent } from "@/components/WebAnalyticsConsent";

export const metadata: Metadata = {
  title: {
    default: "LIVENTO - Ng??i d?n AI Livestream cho doanh nghiệp Việt",
    template: "%s | LIVENTO",
  },
  description:
    "Chuẩn bị, kiểm duyệt và vận hành Ng??i d?n AI livestream đa nền tảng trong một Studio được hướng dẫn từng bước.",
  applicationName: "LIVENTO",
  robots: { index: false, follow: false },
  referrer: "strict-origin-when-cross-origin",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await headers();
  return (
    <html lang="vi">
      <body>
        {children}
        <WebAnalyticsConsent />
      </body>
    </html>
  );
}
