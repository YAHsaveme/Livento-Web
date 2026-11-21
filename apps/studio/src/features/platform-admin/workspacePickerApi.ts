import { readAdminMerchants } from "./client.ts";
import type { WorkspaceChoice } from "./workspacePicker.ts";

const PAGE = 100;
const MAX_PAGES = 3;
// Reuses the Admin merchants route (windowed to 365 days, newest first, 100 per page). A search narrows by customer name/email.
export async function readWorkspaceChoices(
  token: string,
  signal: AbortSignal,
  search?: string,
): Promise<WorkspaceChoice[]> {
  const to = new Date();
  const from = new Date(to.getTime() - 365 * 86_400_000);
  const query = search?.trim() || undefined;
  const out: WorkspaceChoice[] = [];
  for (let page = 0; page < (query ? 1 : MAX_PAGES); page++) {
    const data = await readAdminMerchants(
      token,
      {
        from: from.toISOString(),
        to: to.toISOString(),
        bucket: "month",
        limit: PAGE,
        offset: page * PAGE,
        search: query,
      },
      signal,
    );
    out.push(
      ...data.items.map(({ id, name, customers, created_at }) => ({
        id,
        name,
        customers,
        created_at,
      })),
    );
    if (out.length >= data.total || data.items.length < PAGE) break;
  }
  return out;
}
