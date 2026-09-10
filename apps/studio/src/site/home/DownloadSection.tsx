import {
  ArrowRight,
  CheckCircle2,
  Download,
  Globe2,
  Laptop,
  Monitor,
  Share2,
  Smartphone,
  SquarePlus,
  Tablet,
} from "lucide-react";
import { useState } from "react";
import { requestPWAInstall, usePWAInstall } from "../pwa/installStore";

type DownloadTarget = {
  name: string;
  detail: string;
  Icon: typeof Laptop;
  url: string;
};

function safeDownloadURL(value: string | undefined) {
  const url = value?.trim() || "";
  return /^https:\/\//i.test(url) ? url : "";
}

const downloadTargets: DownloadTarget[] = [
  {
    name: "Windows",
    detail: "Dành cho máy tính tại cửa hàng và phòng vận hành.",
    Icon: Laptop,
    url: safeDownloadURL(import.meta.env.VITE_LIVENTO_DOWNLOAD_WINDOWS_URL),
  },
  {
    name: "iPhone và iPad",
    detail: "Theo dõi phiên live và xử lý công việc khi di chuyển.",
    Icon: Tablet,
    url: safeDownloadURL(import.meta.env.VITE_LIVENTO_DOWNLOAD_IOS_URL),
  },
  {
    name: "macOS",
    detail: "Dành cho đội ngũ vận hành trên máy Mac.",
    Icon: Monitor,
    url: safeDownloadURL(import.meta.env.VITE_LIVENTO_DOWNLOAD_MACOS_URL),
  },
  {
    name: "Android",
    detail: "Dùng trên điện thoại và máy tính bảng Android.",
    Icon: Smartphone,
    url: safeDownloadURL(import.meta.env.VITE_LIVENTO_DOWNLOAD_ANDROID_URL),
  },
];

export function DownloadSection({ page = false }: { page?: boolean }) {
  const install = usePWAInstall();
  const [installing, setInstalling] = useState(false);

  async function installApp() {
    if (installing) return;
    setInstalling(true);
    try {
      await requestPWAInstall();
    } finally {
      setInstalling(false);
    }
  }

  return (
    <section
      className={`site-section download-section${page ? " download-section-page" : ""}`}
      id="tai-livento"
    >
      <div className="site-container">
        <div className="download-heading">
          <span>Ứng dụng LIVENTO</span>
          <h2>Làm việc tại studio, cửa hàng hoặc khi đang di chuyển.</h2>
          <p>
            Dùng ngay trên web hoặc cài ứng dụng web LIVENTO trên thiết bị. Bản native chỉ mở tải
            khi có đường dẫn phát hành chính thức.
          </p>
        </div>

        <div className="download-layout">
          <article className="download-web-card">
            <div className="download-web-visual" aria-hidden="true">
              <Globe2 size={38} />
              <span className="download-pulse-line" />
              <span className="download-pulse-line" />
              <span className="download-pulse-line" />
            </div>
            <div>
              <span className="download-availability">Web và ứng dụng cài đặt được</span>
              <h3>LIVENTO trên mọi thiết bị</h3>
              <p>
                Cùng một Studio cho máy tính, điện thoại và máy tính bảng. Dữ liệu nghiệp vụ vẫn lấy
                trực tiếp từ backend khi có mạng.
              </p>
              {install.installed && (
                <div className="download-installed-state" role="status">
                  <CheckCircle2 size={18} />
                  <span>Ứng dụng LIVENTO đã được cài trên thiết bị này.</span>
                </div>
              )}
              <div className="download-web-actions">
                {install.mode === "prompt" && (
                  <button
                    className="site-button site-button-primary"
                    type="button"
                    onClick={() => void installApp()}
                    disabled={installing}
                  >
                    <Download size={17} /> {installing ? "Đang mở cài đặt" : "Cài ứng dụng"}
                  </button>
                )}
                <a
                  className={`site-button ${install.mode === "prompt" ? "site-button-outline" : "site-button-primary"}`}
                  href="/studio"
                >
                  Mở Studio <ArrowRight size={17} />
                </a>
              </div>
              {install.mode === "ios_manual" && (
                <div
                  className="download-install-guide"
                  aria-label="Cách cài LIVENTO trên iPhone và iPad"
                >
                  <strong>Cài trên iPhone hoặc iPad</strong>
                  <span>
                    <Share2 size={16} /> Trong Safari, chọn Chia sẻ.
                  </span>
                  <span>
                    <SquarePlus size={16} /> Chọn “Thêm vào Màn hình chính”.
                  </span>
                </div>
              )}
              {install.mode === "browser_manual" && !install.installed && (
                <p className="download-install-help">
                  Nếu nút cài chưa xuất hiện, mở menu trình duyệt và chọn “Cài đặt ứng dụng” hoặc
                  “Thêm vào màn hình chính”.
                </p>
              )}
            </div>
          </article>

          <div className="download-device-list">
            {downloadTargets.map(({ name, detail, Icon, url }) => (
              <article key={name}>
                <span className="download-device-icon">
                  <Icon size={23} />
                </span>
                <div>
                  <h3>{name}</h3>
                  <p>{detail}</p>
                </div>
                {url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    <Download size={17} /> Tải xuống
                  </a>
                ) : (
                  <button type="button" disabled aria-label={`${name} đang chuẩn bị phát hành`}>
                    Đang chuẩn bị
                  </button>
                )}
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
