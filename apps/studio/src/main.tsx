import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SiteRouter } from "./site/SiteRouter";
import { rootErrorOptions } from "./studio/faultLog";
import { ErrorBoundary } from "./studio/StudioFaults";
import "@livento/web-contract/tokens.scss";
import "./styles.scss";
import "./studio-experience.scss";
import "./site/site.scss";
import "./styles/_p1-console.scss";
import "./styles/_customer-ready.scss";
import "./styles/_ui-polish.scss";
import "@livento/web-contract/brand.scss";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Không tìm thấy #root để gắn giao diện LIVENTO.");
}

createRoot(root, rootErrorOptions).render(
  <StrictMode>
    <ErrorBoundary label="LIVENTO" fullPage>
      <SiteRouter />
    </ErrorBoundary>
  </StrictMode>,
);
