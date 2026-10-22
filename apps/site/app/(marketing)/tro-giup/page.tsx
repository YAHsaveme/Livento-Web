import type { Metadata } from "next";
import { HelpCenter } from "@/components/HelpCenter";

export const metadata: Metadata = {
  title: "Trung tâm trợ giúp LIVENTO",
  description: "Hướng dẫn tài khoản, kết nối, live, thanh toán và xuất dữ liệu Livento.",
};
export default function HelpPage() {
  return <HelpCenter />;
}
