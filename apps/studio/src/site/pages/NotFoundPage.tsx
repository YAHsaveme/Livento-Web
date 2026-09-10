import { ArrowLeft } from "lucide-react";
import { Brand } from "../components/Brand";
import { useDocumentTitle } from "../useDocumentTitle";

export function NotFoundPage() {
  useDocumentTitle("Không tìm thấy trang - LIVENTO");
  return (
    <main className="not-found">
      <Brand inverse />
      <span>404</span>
      <h1>Trang này chưa lên sóng.</h1>
      <p>Đường dẫn có thể đã thay đổi hoặc không còn tồn tại.</p>
      <a className="site-button site-button-primary" href="/">
        <ArrowLeft size={17} /> Về trang chủ
      </a>
    </main>
  );
}
