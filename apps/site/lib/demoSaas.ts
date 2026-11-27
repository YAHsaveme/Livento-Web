import { existsSync } from "node:fs";
import { join } from "node:path";
import { DEMO_SAAS_POSTER, DEMO_SAAS_VIDEO } from "@/components/home/demoSaasAssets";

/**
 * Whether the deployment actually ships the DEMO SAAS files. When it does not, the Homepage shows
 * an explicit non-video placeholder; it never substitutes any other film. Paths are fixed constants
 * resolved under this app's own public folder (the standalone image copies it next to server.js).
 */
export function demoSaasAvailable(): boolean {
  const publicDir = join(process.cwd(), "public");
  return [DEMO_SAAS_VIDEO, DEMO_SAAS_POSTER].every((asset) =>
    existsSync(join(publicDir, ...asset.split("/").filter(Boolean))),
  );
}
