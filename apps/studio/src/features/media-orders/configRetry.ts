import type { MediaOrderConfig } from "./model";

// A config read that fails (rate limit or token refresh right after the PayOS redirect) looks the same as
// "feature off", and used to hide the tab until the next reload. Re-ask a few times before accepting "off".
export const CONFIG_RETRY_DELAYS_MS = [2_000, 6_000, 15_000];

export async function readConfigWithRetry(
  read: () => Promise<MediaOrderConfig>,
  aborted: () => boolean,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<MediaOrderConfig | null> {
  let config = await read();
  for (const delay of CONFIG_RETRY_DELAYS_MS) {
    if (config.enabled || aborted()) break;
    await wait(delay);
    if (aborted()) return null;
    config = await read();
  }
  return aborted() ? null : config;
}

/** The one-shot `workspace` hint (set by the payment return link) is dropped once it has been used. */
export function withoutWorkspaceParam(href: string): string {
  const url = new URL(href);
  url.searchParams.delete("workspace");
  return `${url.pathname}${url.search}${url.hash}`;
}
