import { SiteFrame } from "../components/SiteFrame";
import { HelpCenterContent } from "../help/HelpCenterContent";
import { useDocumentTitle } from "../useDocumentTitle";

export function HelpPage() {
  useDocumentTitle(
    "Trung tâm trợ giúp LIVENTO",
    "Hướng dẫn tài khoản, kết nối, live, thanh toán và xuất dữ liệu Livento.",
  );
  return (
    <SiteFrame>
      <HelpCenterContent />
    </SiteFrame>
  );
}
