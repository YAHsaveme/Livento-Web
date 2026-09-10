import { SiteFrame } from "../components/SiteFrame";
import { DownloadSection } from "../home/DownloadSection";
import { useDocumentTitle } from "../useDocumentTitle";

export function DownloadPage() {
  useDocumentTitle(
    "Tải LIVENTO cho thiết bị của bạn",
    "Dùng LIVENTO trên web và theo dõi trạng thái phát hành cho Windows, iPhone, iPad và Android.",
  );

  return (
    <SiteFrame>
      <DownloadSection page />
    </SiteFrame>
  );
}
