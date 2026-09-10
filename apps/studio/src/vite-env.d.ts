/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_LIVENTO_API_BASE_URL?: string;
  readonly VITE_LIVENTO_CONTACT_EMAIL?: string;
  readonly VITE_LIVENTO_ENABLE_DEMO_AUTH?: string;
  readonly VITE_LIVENTO_ENABLE_DEMO_DATA?: string;
  readonly VITE_LIVENTO_DOWNLOAD_WINDOWS_URL?: string;
  readonly VITE_LIVENTO_DOWNLOAD_IOS_URL?: string;
  readonly VITE_LIVENTO_DOWNLOAD_MACOS_URL?: string;
  readonly VITE_LIVENTO_DOWNLOAD_ANDROID_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
