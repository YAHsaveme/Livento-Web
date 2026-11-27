/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_LIVENTO_PRODUCT_USAGE_ENABLED?: string;
  readonly VITE_LIVENTO_API_BASE_URL?: string;
  readonly VITE_LIVENTO_SITE_ORIGIN?: string;
  readonly VITE_LIVENTO_CONTACT_EMAIL?: string;
  readonly VITE_LIVENTO_ENABLE_DEMO_AUTH?: string;
  readonly VITE_LIVENTO_ENABLE_DEMO_DATA?: string;
  readonly VITE_LIVENTO_STRUCTURED_SCRIPT_SAVE?: string;
  // P0-FB-021: truthful merchant outcomes. Default off; also needs backend merchant.outcomes.v1.
  readonly VITE_P0_MERCHANT_OUTCOMES_ENABLED?: string;
  readonly VITE_P0_PLATFORM_ADMIN_ENABLED?: string;
  // Admin revenue list by paid time. Default off; set only after the API serving it honours time_basis=paid_at.
  readonly VITE_ADMIN_REVENUE_PAID_TIME_BASIS?: string;
  // Live follow (AI host position + per-comment outcome). Default off; needs Runtime + API support.
  readonly VITE_LIVENTO_LIVE_FOLLOW_ENABLED?: string;
  // "Chốt qua comment" order tracking. Default off; also needs LIVENTO_ORDER_TRACKING_ENABLED on the API.
  readonly VITE_ORDER_TRACKING_ENABLED?: string;
  readonly VITE_BYOK_AVATAR_ENABLED?: string;
  // Product intake (paste a description, tick the extracted facts). Default off; also needs the API intake routes.
  readonly VITE_PRODUCT_INTAKE_ENABLED?: string;
  readonly VITE_LIVENTO_DOWNLOAD_WINDOWS_URL?: string;
  readonly VITE_LIVENTO_DOWNLOAD_IOS_URL?: string;
  readonly VITE_LIVENTO_DOWNLOAD_MACOS_URL?: string;
  readonly VITE_LIVENTO_DOWNLOAD_ANDROID_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
