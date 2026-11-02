import type { Metadata } from "next";
import { headers } from "next/headers";
import { liventoBrand } from "@livento/web-contract";
import "@livento/web-contract/tokens.scss";
import "./globals.scss";
import { WebAnalyticsConsent } from "@/components/WebAnalyticsConsent";

export const metadata: Metadata = {
  metadataBase: new URL(liventoBrand.publicOrigin),
  title: {
    default: "LIVENTO - Người dẫn AI Livestream cho doanh nghiệp Việt",
    template: "%s | LIVENTO",
  },
  description:
    "Chuẩn bị sản phẩm, chọn một Người dẫn AI, nghe thử giọng nói và vận hành Facebook Live trong LIVENTO Studio.",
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
