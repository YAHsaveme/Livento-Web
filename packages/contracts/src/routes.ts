export const routePaths = {
  home: "/",
  product: "/san-pham",
  kolMarketplace: "/kol-ai",
  about: "/ve-livento",
  privacy: "/bao-mat",
  terms: "/dieu-khoan",
  login: "/dang-nhap",
  register: "/dang-ky",
  invitation: "/tham-gia",
  forgotPassword: "/quen-mat-khau",
  contact: "/lien-he",
  help: "/tro-giup",
  download: "/tai-ung-dung",
  checkout: "/thanh-toan",
  paymentResult: "/thanh-toan/ket-qua",
  tikTokOAuthCallback: "/tiktok/oauth/callback",
  platformOAuthCallback: "/platforms/oauth/callback",
  studio: "/studio",
  runtimeOperations: "/van-hanh-ai",
  platformAdmin: "/quan-tri-he-thong",
} as const;

export type RouteId = keyof typeof routePaths;
export type RoutePath = (typeof routePaths)[RouteId];
export type MigrationWave = "marketing" | "auth" | "commerce" | "integration" | "studio-last";
export type ShadowRouteStatus = "planned" | "ready" | "partial";

export const shadowRouteStatus = {
  home: { status: "ready", scope: "marketing-home" },
  product: { status: "planned", scope: "marketing-detail" },
  kolMarketplace: { status: "planned", scope: "marketing-detail" },
  about: { status: "planned", scope: "marketing-detail" },
  privacy: { status: "planned", scope: "legal" },
  terms: { status: "planned", scope: "legal" },
  login: { status: "ready", scope: "auth-login" },
  register: { status: "ready", scope: "auth-register" },
  invitation: { status: "planned", scope: "auth-invitation" },
  forgotPassword: { status: "ready", scope: "auth-password-reset" },
  contact: { status: "planned", scope: "marketing-contact" },
  help: { status: "ready", scope: "customer-help" },
  download: { status: "planned", scope: "pwa-install" },
  checkout: { status: "planned", scope: "commerce-checkout" },
  paymentResult: { status: "planned", scope: "commerce-result" },
  tikTokOAuthCallback: { status: "planned", scope: "integration-callback" },
  platformOAuthCallback: { status: "planned", scope: "integration-callback" },
  studio: { status: "partial", scope: "project-launcher-only" },
  runtimeOperations: { status: "planned", scope: "platform-operators" },
  platformAdmin: { status: "planned", scope: "platform-admin-read-only" },
} as const satisfies Record<RouteId, { status: ShadowRouteStatus; scope: string }>;

export const frontendRuntimeContract = {
  current: "vite",
  target: "next-app-router",
  rollbackArtifact: "vite-static",
  shadowRuntime: "next-standalone",
  standaloneRenderers: ["/studio-layout.html"],
} as const;

export const routeManifest = [
  {
    id: "platformAdmin",
    path: routePaths.platformAdmin,
    wave: "integration",
    nextTarget: "app/(operations)/quan-tri-he-thong/page.tsx",
  },
  {
    id: "runtimeOperations",
    path: routePaths.runtimeOperations,
    wave: "integration",
    nextTarget: "app/(operations)/van-hanh-ai/page.tsx",
  },
  { id: "home", path: routePaths.home, wave: "marketing", nextTarget: "app/(marketing)/page.tsx" },
  {
    id: "product",
    path: routePaths.product,
    wave: "marketing",
    nextTarget: "app/(marketing)/san-pham/page.tsx",
  },
  {
    id: "kolMarketplace",
    path: routePaths.kolMarketplace,
    wave: "marketing",
    nextTarget: "app/(marketing)/kol-ai/page.tsx",
  },
  {
    id: "about",
    path: routePaths.about,
    wave: "marketing",
    nextTarget: "app/(marketing)/ve-livento/page.tsx",
  },
  {
    id: "privacy",
    path: routePaths.privacy,
    wave: "marketing",
    nextTarget: "app/(marketing)/bao-mat/page.tsx",
  },
  {
    id: "terms",
    path: routePaths.terms,
    wave: "marketing",
    nextTarget: "app/(marketing)/dieu-khoan/page.tsx",
  },
  {
    id: "contact",
    path: routePaths.contact,
    wave: "marketing",
    nextTarget: "app/(marketing)/lien-he/page.tsx",
  },
  {
    id: "help",
    path: routePaths.help,
    wave: "marketing",
    nextTarget: "app/(marketing)/tro-giup/page.tsx",
  },
  {
    id: "download",
    path: routePaths.download,
    wave: "marketing",
    nextTarget: "app/(marketing)/tai-ung-dung/page.tsx",
  },
  {
    id: "login",
    path: routePaths.login,
    wave: "auth",
    nextTarget: "app/(auth)/dang-nhap/page.tsx",
  },
  {
    id: "register",
    path: routePaths.register,
    wave: "auth",
    nextTarget: "app/(auth)/dang-ky/page.tsx",
  },
  {
    id: "invitation",
    path: routePaths.invitation,
    wave: "auth",
    nextTarget: "app/(auth)/tham-gia/page.tsx",
  },
  {
    id: "forgotPassword",
    path: routePaths.forgotPassword,
    wave: "auth",
    nextTarget: "app/(auth)/quen-mat-khau/page.tsx",
  },
  {
    id: "checkout",
    path: routePaths.checkout,
    wave: "commerce",
    nextTarget: "app/(commerce)/thanh-toan/page.tsx",
  },
  {
    id: "paymentResult",
    path: routePaths.paymentResult,
    wave: "commerce",
    nextTarget: "app/(commerce)/thanh-toan/ket-qua/page.tsx",
  },
  {
    id: "tikTokOAuthCallback",
    path: routePaths.tikTokOAuthCallback,
    wave: "integration",
    nextTarget: "app/(integration)/tiktok/oauth/callback/page.tsx",
  },
  {
    id: "platformOAuthCallback",
    path: routePaths.platformOAuthCallback,
    wave: "integration",
    nextTarget: "app/(integration)/platforms/oauth/callback/page.tsx",
  },
  { id: "studio", path: routePaths.studio, wave: "studio-last", nextTarget: "app/studio/page.tsx" },
] as const satisfies ReadonlyArray<{
  id: RouteId;
  path: RoutePath;
  wave: MigrationWave;
  nextTarget: string;
}>;

export function normalizeRoutePath(pathname: string) {
  const normalized = pathname.replace(/\/+$/, "");
  return normalized || routePaths.home;
}
