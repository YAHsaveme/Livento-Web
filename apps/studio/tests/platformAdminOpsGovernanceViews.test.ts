import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function view(name: string) {
  return readFileSync(
    new URL(`../src/features/platform-admin/views/${name}.tsx`, import.meta.url),
    "utf8",
  );
}

test("ops and governance views stay read-only and use plain business language", () => {
  for (const name of [
    "LivestreamOperationsView",
    "AIQualityView",
    "CreditCostsView",
    "DataQualityView",
    "AuditSecurityView",
  ]) {
    const source = view(name);
    assert.match(source, /<h2/);
    assert.doesNotMatch(
      source,
      /dangerouslySetInnerHTML|method=["'](?:post|put|patch|delete)|download=/i,
    );
  }
});

test("livestream AI and cost views consume only bounded legacy dashboard evidence", () => {
  const live = view("LivestreamOperationsView");
  for (const id of ["live_sessions_now", "terminal_failed", "control_lost", "runtime_lost"])
    assert.ok(live.includes(id), `missing ${id}`);
  const ai = view("AIQualityView");
  for (const id of [
    "moderation_blocked",
    "llm_error_rate",
    "tts_error_rate",
    "lemonslice_error_rate",
  ])
    assert.ok(ai.includes(id), `missing ${id}`);
  const cost = view("CreditCostsView");
  for (const id of [
    "live_credit_minutes_used",
    "provider_cost_per_live_minute",
    "estimated_margin",
  ])
    assert.ok(cost.includes(id), `missing ${id}`);
});

test("data quality explains website and Studio separately without raw IP precision", () => {
  const source = view("DataQualityView");
  for (const field of [
    "source_freshness_seconds",
    "average_ingestion_lag_seconds",
    "region_coverage_percent",
    "consented_event_coverage",
  ])
    assert.ok(source.includes(field), `missing ${field}`);
  assert.match(source, /Website/);
  assert.match(source, /Studio/);
  assert.doesNotMatch(source, /raw.?ip|ip_address|latitude|longitude|tọa độ/i);
});

test("audit view renders only safe aggregate metadata", () => {
  const source = view("AuditSecurityView");
  for (const field of ["route", "outcome", "events", "last_recorded_at", "total_events"])
    assert.ok(source.includes(field), `missing ${field}`);
  assert.doesNotMatch(source, /password|access_token|refresh_token|authorization|source_ip/i);
});

test("all fourteen admin destinations are reachable without exposing a 12-month operational dashboard query", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  const navigation = readFileSync(
    new URL("../src/features/platform-admin/AdminNavigation.tsx", import.meta.url),
    "utf8",
  );
  for (const name of [
    "LivestreamOperationsView",
    "AIQualityView",
    "CreditCostsView",
    "DataQualityView",
    "AuditSecurityView",
  ])
    assert.ok(dashboard.includes(name), `dashboard must render ${name}`);
  for (const id of ["livestream", "ai-quality", "credit-costs", "data-quality", "audit-security"])
    assert.match(dashboard, new RegExp(`activeView === ["']${id}["']`));
  assert.match(navigation, /fullNavigationItems/);
  assert.doesNotMatch(dashboard, /<option value=\{?8760\}?|<option value=["']8760["']/);
});

test("operational detail exposes freshness and audit aggregates are fully pageable", () => {
  const legacy = view("LegacyOperationalMetricGrid");
  const audit = view("AuditSecurityView");
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  assert.match(legacy, /FreshnessBadge/);
  assert.match(legacy, /generated_at/);
  assert.match(dashboard, /auditOffset/);
  assert.match(dashboard, /offset:\s*auditOffset/);
  assert.match(audit, /onPageChange/);
  assert.match(audit, /Trang trước/);
  assert.match(audit, /Trang sau/);
});
