import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  buildTrendSegments,
  formatAdminMetric,
  metricStateLabel,
  vnd,
} from "../src/features/platform-admin/components/metricFormatting.ts";

function source(name: string) {
  return readFileSync(
    new URL(`../src/features/platform-admin/components/${name}`, import.meta.url),
    "utf8",
  );
}

test("metric formatting keeps measured zero distinct from every missing state", () => {
  assert.equal(formatAdminMetric("available", 0), "0");
  assert.equal(formatAdminMetric("unknown", null), "Chưa có dữ liệu");
  assert.equal(formatAdminMetric("unsupported", null), "Chưa có dữ liệu");
  assert.equal(formatAdminMetric("unavailable", null), "Tạm thời không khả dụng");
  assert.throws(() => formatAdminMetric("unknown", 0));
  assert.throws(() => formatAdminMetric("available", null));
});

test("VND formatter is commercial and Vietnamese without inventing decimals", () => {
  assert.match(vnd(0), /0/);
  assert.match(vnd(1250000), /1[.\s]?250[.\s]?000/);
  assert.match(vnd(1250000), /₫|VND/);
  assert.throws(() => vnd(-1));
});

test("trend segments keep null samples as real gaps instead of numeric zero", () => {
  assert.deepEqual(
    buildTrendSegments([
      { label: "T1", value: 4 },
      { label: "T2", value: null },
      { label: "T3", value: 2 },
      { label: "T4", value: 0 },
    ]),
    [
      [{ label: "T1", value: 4 }],
      [
        { label: "T3", value: 2 },
        { label: "T4", value: 0 },
      ],
    ],
  );
});

test("metric state labels are explicit text and never color-only", () => {
  assert.equal(metricStateLabel("available"), "Đã đo");
  assert.equal(metricStateLabel("loading"), "Đang tải…");
  assert.equal(metricStateLabel("forbidden"), "Không có quyền xem");
  assert.equal(metricStateLabel("unknown"), "Chưa có dữ liệu");
  assert.equal(metricStateLabel("unsupported"), "Chưa có dữ liệu");
  assert.equal(metricStateLabel("unavailable"), "Tạm thời không khả dụng");
});

test("metric cards announce their state once instead of stacking repeated live-status text", () => {
  const metric = source("MetricCard.tsx");
  const state = source("MetricState.tsx");
  assert.match(metric, /<article/);
  assert.match(metric, /<h3/);
  assert.doesNotMatch(metric, /aria-label=/);
  assert.doesNotMatch(metric, /<MetricState/);
  assert.match(state, /role="status"/);
  assert.doesNotMatch(metric + state, /dangerouslySetInnerHTML/);
});

test("trend and breakdown charts provide a text table/list alternative and never hide meaning in color", () => {
  const trend = source("TrendChart.tsx");
  const breakdown = source("BreakdownChart.tsx");
  assert.match(trend, /<figure/);
  assert.match(trend, /<figcaption/);
  assert.match(trend, /<table/);
  assert.match(trend, /buildIndexedTrendSegments/);
  assert.match(breakdown, /<figure/);
  assert.match(breakdown, /<ul/);
  assert.match(breakdown, /aria-label=/);
  assert.doesNotMatch(trend + breakdown, /dangerouslySetInnerHTML/);
});

test("data table uses semantic headers, a named focusable scroll region and plain React text", () => {
  const table = source("DataTable.tsx");
  assert.match(table, /<table/);
  assert.match(table, /<caption/);
  assert.match(table, /scope="col"/);
  assert.match(table, /tabIndex=\{0\}/);
  assert.match(table, /aria-label=/);
  assert.doesNotMatch(table, /dangerouslySetInnerHTML/);
});

test("loading/error/freshness primitives have textual semantics in addition to icons/colors", () => {
  const adminState = source("AdminState.tsx");
  const freshness = source("FreshnessBadge.tsx");
  assert.match(adminState, /role=\{kind === "loading" \? "status" : "alert"\}/);
  assert.match(adminState, /Đang tải/);
  assert.match(adminState, /Không có quyền/);
  assert.match(adminState, /Tạm thời không khả dụng/);
  assert.match(freshness, /Mới cập nhật|Dữ liệu đã cũ/);
  assert.doesNotMatch(adminState + freshness, /dangerouslySetInnerHTML/);
});


test("trend polylines have a visible theme-aware stroke", () => {
  const chart = source("TrendChart.tsx");
  assert.match(chart, /<polyline/);
  assert.match(chart, /stroke="var\(--pa-brand-primary\)"/);
  assert.match(chart, /strokeWidth="1\.5"/);
});
test("trend chart uses stable point indexes when labels or values repeat", () => {
  const chart = source("TrendChart.tsx");
  assert.doesNotMatch(chart, /points\.indexOf\(|points\.find\(/);
  assert.match(chart, /buildIndexedTrendSegments/);
  assert.match(chart, /key=\{`\$\{point\.label\}-\$\{index\}`\}/);
});


test("trend gradient never starts from the low-contrast deep brand tone", () => {
  const chart = source("TrendChart.tsx");
  assert.doesNotMatch(chart, /stopColor="var\(--pa-brand-deep\)"/);
  assert.match(chart, /stopColor="var\(--pa-brand-primary\)"/);
  assert.match(chart, /stopColor="var\(--pa-brand-accent\)"/);
});
