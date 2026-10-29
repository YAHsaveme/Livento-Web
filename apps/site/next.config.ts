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

const nextConfig: NextConfig = {
  output: "standalone",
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
