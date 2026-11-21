import { platformAdminMockFlag } from "../features/platform-admin/mockMode";
import { normalizeRoutePath, routePaths } from "@livento/web-contract";
import { lazy, Suspense } from "react";
import { HomePage } from "./home/HomePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { Brand } from "./components/Brand";
import { LiventoLoader } from "./components/LiventoLoader";
import { SupportDock } from "./support/SupportDock";
import { PWAStatusNotice } from "./pwa/PWAStatusNotice";
import { WebAnalyticsConsent } from "./privacy/WebAnalyticsConsent";
import { platformAdminFlag } from "../features/platform-admin/session";

const DashboardApp = lazy(() => import("../App"));
const RuntimeOperations = lazy(() =>
  import("../features/runtime-operations/RuntimeOperations").then((module) => ({
    default: module.RuntimeOperations,
  })),
);
const ForgotPasswordPage = lazy(() =>
  import("./auth/ForgotPasswordPage").then((module) => ({ default: module.ForgotPasswordPage })),
);
const InvitationPage = lazy(() =>
  import("./auth/InvitationPage").then((module) => ({ default: module.InvitationPage })),
);
const LoginPage = lazy(() =>
  import("./auth/LoginPage").then((module) => ({ default: module.LoginPage })),
);
const RegisterPage = lazy(() =>
  import("./auth/RegisterPage").then((module) => ({ default: module.RegisterPage })),
);
const CheckoutPage = lazy(() =>
  import("./billing/CheckoutPage").then((module) => ({ default: module.CheckoutPage })),
);
const PaymentResultPage = lazy(() =>
  import("./billing/PaymentResultPage").then((module) => ({ default: module.PaymentResultPage })),
);
const PlatformOAuthCallbackPage = lazy(() =>
  import("./platform/PlatformOAuthCallbackPage").then((module) => ({
    default: module.PlatformOAuthCallbackPage,
  })),
);
const TikTokOAuthCallbackPage = lazy(() =>
  import("./tiktok/TikTokOAuthCallbackPage").then((module) => ({
    default: module.TikTokOAuthCallbackPage,
  })),
);
const AboutPage = lazy(() =>
  import("./pages/AboutPage").then((module) => ({ default: module.AboutPage })),
);
const ContactPage = lazy(() =>
  import("./pages/ContactPage").then((module) => ({ default: module.ContactPage })),
);
const HelpPage = lazy(() =>
  import("./pages/HelpPage").then((module) => ({ default: module.HelpPage })),
);
const DownloadPage = lazy(() =>
  import("./pages/DownloadPage").then((module) => ({ default: module.DownloadPage })),
);
const LegalPage = lazy(() =>
  import("./pages/LegalPage").then((module) => ({ default: module.LegalPage })),
);
const MarketplacePage = lazy(() =>
  import("./pages/MarketplacePage").then((module) => ({ default: module.MarketplacePage })),
);
const ProductPage = lazy(() =>
  import("./pages/ProductPage").then((module) => ({ default: module.ProductPage })),
);

function currentPath() {
  return normalizeRoutePath(window.location.pathname);
}

export function SiteRouter() {
  let page;
  switch (currentPath()) {
    case routePaths.home:
      page = <HomePage />;
      break;
    case routePaths.product:
      page = <ProductPage />;
      break;
    case routePaths.kolMarketplace:
      page = <MarketplacePage />;
      break;
    case routePaths.about:
      page = <AboutPage />;
      break;
    case routePaths.privacy:
      page = <LegalPage type="privacy" />;
      break;
    case routePaths.terms:
      page = <LegalPage type="terms" />;
      break;
    case routePaths.login:
      page = <LoginPage />;
      break;
    case routePaths.register:
      page = <RegisterPage />;
      break;
    case routePaths.invitation:
      page = <InvitationPage />;
      break;
    case routePaths.forgotPassword:
      page = <ForgotPasswordPage />;
      break;
    case routePaths.contact:
      page = <ContactPage />;
      break;
    case routePaths.help:
      page = <HelpPage />;
      break;
    case routePaths.download:
      page = <DownloadPage />;
      break;
    case routePaths.checkout:
      page = <CheckoutPage />;
      break;
    case routePaths.paymentResult:
      page = <PaymentResultPage />;
      break;
    case routePaths.tikTokOAuthCallback:
      page = <TikTokOAuthCallbackPage />;
      break;
    case routePaths.platformOAuthCallback:
      page = <PlatformOAuthCallbackPage />;
      break;
    case routePaths.studio:
      page = <DashboardApp />;
      break;
    case routePaths.platformAdmin:
      page = platformAdminMockFlag() || platformAdminFlag() ? <DashboardApp /> : <NotFoundPage />;
      break;
    case routePaths.runtimeOperations:
      page = <RuntimeOperations />;
      break;
    default:
      page = <NotFoundPage />;
  }

  return (
    <>
      <div
        className={currentPath() === routePaths.studio ? "studio-workspace-layout" : undefined}
        data-lv-theme={currentPath() === routePaths.studio ? "dark" : undefined}
      >
        <Suspense
          fallback={
            // The Studio chunk starts behind the same gate the data phase uses, so the entry shows
            // one continuous loading screen instead of two different ones back to back.
            currentPath() === routePaths.studio ? (
              <div className="studio-gate studio-startup-gate" data-lv-theme="dark">
                <Brand compact />
                <LiventoLoader compact label="Đang chuẩn bị dữ liệu vận hành" />
              </div>
            ) : (
              <LiventoLoader />
            )
          }
        >
          {page}
        </Suspense>
        {currentPath() === routePaths.studio && <SupportDock />}
      </div>
      {!(currentPath() === routePaths.platformAdmin && platformAdminMockFlag()) && (
        <PWAStatusNotice />
      )}
      {currentPath() !== routePaths.runtimeOperations &&
        currentPath() !== routePaths.platformAdmin &&
        currentPath() !== routePaths.studio && <SupportDock />}
      {currentPath() !== routePaths.platformAdmin && <WebAnalyticsConsent path={currentPath()} />}
    </>
  );
}
