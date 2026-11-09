import type { AuditRowsPage, AuditRowsQuery } from "./auditRowsContracts.ts";

// Preview and test double: 60 rows, filtered and paged like the server does.
const all = Array.from({ length: 60 }, (_, i) => ({
  id: `7d000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
  subject_id: "7e000000-0000-4000-8000-000000000001",
  route: i % 3 ? "media-orders" : "plans",
  outcome: i % 5 ? "allowed" : "denied",
  event_count: 1,
  recorded_at: new Date(Date.UTC(2026, 10, 9, 2, 0, 0) - i * 60000).toISOString(),
  window_from: null,
  window_to: null,
}));
export async function mockAuditRows(query: AuditRowsQuery): Promise<AuditRowsPage> {
  const rows = all.filter(
    (r) =>
      (!query.route || r.route === query.route) && (!query.outcome || r.outcome === query.outcome),
  );
  const items = rows.slice(query.offset, query.offset + query.limit);
  const has_more = query.offset + query.limit < rows.length;
  return {
    items,
    limit: query.limit,
    offset: query.offset,
    has_more,
    next_offset: has_more ? query.offset + query.limit : null,
  };
}
