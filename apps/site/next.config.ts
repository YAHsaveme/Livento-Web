import path from "node:path";
import type { NextConfig } from "next";

function apiUpstream() {
  const value = process.env.LIVENTO_API_ORIGIN?.trim().replace(/\/+$/, "");
  if (!value) return "";
  const url = new URL(value);
  const developmentHTTP = process.env.NODE_ENV !== "production" && url.protocol === "http:";
  if (url.protocol !== "https:" && !developmentHTTP) {
    throw new Error("LIVENTO_API_ORIGIN phải sử dụng HTTPS ngoài môi trường development.");
  }
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error(
      "LIVENTO_API_ORIGIN chỉ được chứa origin, không chứa credential, path, query hoặc fragment.",
    );
  }
  return url.origin;
}

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), geolocation=(), payment=(self), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

// `npm run dev` binds 0.0.0.0 so LAN devices can reach the Site, but the canonical local URL is
// http://127.0.0.1:4180. Next blocks dev-only resources (HMR, hydration chunks) from origins that
// are not allow-listed, which left the Site unhydrated. Production ignores this setting.
function allowedDevOrigins() {
  const extra = (process.env.LIVENTO_DEV_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return ["127.0.0.1", "localhost", ...extra];
}

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: allowedDevOrigins(),
  // The dev-only route badge is a fixed layer at the bottom-left that sits on top of the in-flow
  // mobile assistant dock and breaks pointer hit-testing in browser QA. Compile/runtime errors are
  // still surfaced by Next; production never ships this layer.
  devIndicators: false,
  outputFileTracingRoot: path.join(process.cwd(), "../.."),
  poweredByHeader: false,
  reactStrictMode: true,
  images: { qualities: [75, 90] },
  transpilePackages: ["@livento/web-contract"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    const upstream = apiUpstream();
    if (!upstream) return [];
    return [{ source: "/api/:path*", destination: `${upstream}/api/:path*` }];
  },
};

export default nextConfig;
