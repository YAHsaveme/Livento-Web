// Browser fixture gateway: started separately by Livento-API's runtimeops-preview.
// This configuration is never used by the production build.
import { mergeConfig } from "vite";
import config from "../vite.config.ts";

export default mergeConfig(config, {
  server: {
    host: "127.0.0.1",
    port: 4275,
    strictPort: true,
    proxy: {
      "/api/v1/auth": { target: "http://127.0.0.1:4806", rewrite: (path: string) => path },
      "/api/v1/operations/ai-runtime": { target: "http://127.0.0.1:4806" },
      "/healthz": { target: "http://127.0.0.1:4806" },
    },
  },
});
