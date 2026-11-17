import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { resolve } from "node:path";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["pwa/apple-touch-icon.png"],
      manifest: {
        id: "/",
        name: "LIVENTO AI Livestream Studio",
        short_name: "LIVENTO",
        description: "Chuẩn bị và vận hành Người dẫn AI livestream bán hàng trên Facebook.",
        lang: "vi",
        // "/" is the network-only marketing home; the installed app opens Studio so it still launches offline.
        start_url: "/studio",
        scope: "/",
        display: "standalone",
        background_color: "#0C1446",
        theme_color: "#0C1446",
        categories: ["business", "productivity"],
        icons: [
          { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/pwa/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "/pwa/icon-monochrome-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "monochrome",
          },
        ],
        shortcuts: [
          {
            name: "Mở Studio",
            short_name: "Studio",
            url: "/studio",
            icons: [{ src: "/pwa/icon-192.png", sizes: "192x192" }],
          },
          {
            name: "Thư viện Người dẫn AI",
            short_name: "Người dẫn AI",
            url: "/kol-ai",
            icons: [{ src: "/pwa/icon-192.png", sizes: "192x192" }],
          },
          {
            name: "Liên hệ LIVENTO",
            short_name: "Liên hệ",
            url: "/lien-he",
            icons: [{ src: "/pwa/icon-192.png", sizes: "192x192" }],
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,webp,jpg,jpeg,woff2}"],
        // Manifest icons are added explicitly by vite-plugin-pwa. Excluding the
        // public copies here prevents duplicate precache entries.
        // library/ holds the built-in backgrounds, stickers and music (about 12 MB, mostly mp3): the
        // browser fetches an item when someone picks it, so none of it may enter the precache.
        globIgnores: ["pwa/*.png", "brand/official/*.svg", "library/**"],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: "/index.html",
        // "/" is the Next.js marketing home page: never answer it from the Studio precache or shell.
        directoryIndex: null,
        navigateFallbackAllowlist: [/^\/(?!\?|$)/],
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/healthz$/,
          /^\/legal\//,
          /^\/avatars\//,
          /^\/dang-nhap(?:\/|\?|$)/,
          /^\/dang-ky(?:\/|\?|$)/,
          /^\/tham-gia(?:\/|\?|$)/,
          /^\/quen-mat-khau(?:\/|\?|$)/,
          /^\/thanh-toan(?:\/|\?|$)/,
          /^\/tiktok\/oauth(?:\/|\?|$)/,
          /^\/platforms\/oauth(?:\/|\?|$)/,
          /^\/robots\.txt(?:\/|\?|$)/,
          /^\/sitemap\.xml(?:\/|\?|$)/,
        ],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false,
      },
    }),
  ],
  build: {
    // livekit-client ships as one media-focused ESM bundle. It is isolated behind
    // two lazy boundaries and is only downloaded when Studio preview is opened.
    chunkSizeWarningLimit: 550,
    rolldownOptions: {
      input: {
        app: resolve(process.cwd(), "index.html"),
        studioLayout: resolve(process.cwd(), "studio-layout.html"),
      },
      output: {
        manualChunks(id) {
          if (id.includes("@livekit/protocol") || id.includes("/jose/")) {
            return "livekit-protocol";
          }
          if (
            id.includes("/livekit-client/") ||
            id.includes("@livekit/mutex") ||
            id.includes("/webrtc-adapter/") ||
            id.includes("/sdp-transform/")
          ) {
            return "livekit-media";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
    fs: {
      allow: [resolve(process.cwd(), "../..")],
    },
    proxy: {
      "/api/v1/operations/ai-runtime": { target: "http://127.0.0.1:8006" },
      "/healthz": { target: "http://127.0.0.1:8001" },
      "/api/v1/auth": {
        target: "http://127.0.0.1:8001",
        rewrite: (path) => path.replace(/^\/api\/v1\/auth/, ""),
      },
      "/api/v1/studio-layout": { target: "http://127.0.0.1:8004" },
      "/api/v1/tenants": {
        target: "http://127.0.0.1:8002",
        rewrite: (path) => path.replace(/^\/api\/v1\/tenants/, ""),
      },
      "^/api/v1/workspaces/[^/]+/ai-hosts": { target: "http://127.0.0.1:8003" },
      "^/api/v1/workspaces/[^/]+/(streams|studio-media|generation-artifacts|generation-jobs/[^/]+/artifacts)":
        {
          target: "http://127.0.0.1:8004",
        },
      "^/api/v1/workspaces/[^/]+/platforms": { target: "http://127.0.0.1:8005" },
      "^/api/v1/platforms/scripts/media-jobs": {
        target: "http://127.0.0.1:8005",
        rewrite: (path) => path.replace(/^\/api\/v1\/platforms/, ""),
      },
      "/api/v1/platforms": { target: "http://127.0.0.1:8005" },
      "^/api/v1/workspaces/[^/]+/generation/jobs": { target: "http://127.0.0.1:8006" },
      "/api/v1/ai": {
        target: "http://127.0.0.1:8006",
        rewrite: (path) => path.replace(/^\/api\/v1\/ai/, ""),
      },
      "/api/v1/realtime": { target: "http://127.0.0.1:8007" },
      "^/api/v1/workspaces/[^/]+/budget": { target: "http://127.0.0.1:8008" },
      "/api/v1/usage": {
        target: "http://127.0.0.1:8008",
        rewrite: (path) => path.replace(/^\/api\/v1\/usage/, ""),
      },
      "/api/v1/analytics/web-traffic": { target: "http://127.0.0.1:8009" },
      "/api/v1/analytics/product-usage": { target: "http://127.0.0.1:8009" },
      "^/api/v1/workspaces/[^/]+/analytics": { target: "http://127.0.0.1:8009" },
      "^/api/v1/workspaces/[^/]+/moderation": { target: "http://127.0.0.1:8010" },
      "/api/v1/moderation": {
        target: "http://127.0.0.1:8010",
        rewrite: (path) => path.replace(/^\/api\/v1\/moderation/, ""),
      },
      "/api/v1/audit": {
        target: "http://127.0.0.1:8011",
        rewrite: (path) => path.replace(/^\/api\/v1\/audit/, ""),
      },
      "^/api/v1/workspaces/[^/]+/billing": { target: "http://127.0.0.1:8012" },
      "^/api/v1/workspaces/[^/]+/customer/feedback": { target: "http://127.0.0.1:8012" },
      "/api/v1/customer": { target: "http://127.0.0.1:8012" },
    },
  },
  preview: {
    port: 4173,
    strictPort: false,
  },
});
