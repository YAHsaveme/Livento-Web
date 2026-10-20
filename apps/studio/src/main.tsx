import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SiteRouter } from "./site/SiteRouter";
import { ErrorBoundary } from "./studio/StudioFaults";
import "@livento/web-contract/tokens.scss";
import "./styles.scss";
import "./studio-experience.scss";
import "./site/site.scss";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Không tìm thấy #root để gắn giao diện LIVENTO.");
}

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary label="LIVENTO" fullPage>
      <SiteRouter />
    </ErrorBoundary>
  </StrictMode>,
);
