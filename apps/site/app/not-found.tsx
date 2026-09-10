import { routePaths } from "@livento/web-contract";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="shell-state">
      <span>Không tìm thấy trang</span>
      <h1>Đường dẫn này chưa có trong LIVENTO.</h1>
      <p>Quay lại trang chủ hoặc mở Studio để tiếp tục công việc.</p>
      <div className="shell-state-actions">
        <Link className="button button-primary" href={routePaths.home}>
          Về trang chủ
        </Link>
        <Link className="button button-secondary" href={routePaths.studio}>
          Mở Studio
        </Link>
      </div>
    </main>
  );
}
