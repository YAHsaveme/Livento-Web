import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sparklineGeometry } from "../src/features/platform-admin/components/sparkline.ts";

const metricCard = readFileSync(
  new URL("../src/features/platform-admin/components/MetricCard.tsx", import.meta.url),
  "utf8",
);
const overview = readFileSync(
  new URL("../src/features/platform-admin/views/OverviewView.tsx", import.meta.url),
  "utf8",
);

test("sparkline keeps sample positions and breaks the line across missing samples", () => {
  const geometry = sparklineGeometry([100, null, 300]);
  assert.equal(
    geometry.segments.length,
    0,
    "two isolated samples are dots, never a connected line",
  );
  assert.equal(geometry.dots.length, 2);
  assert.equal(geometry.dots[0].x, 0);
  assert.equal(geometry.dots[1].x, 100, "the missing sample still occupies its slot");
});

test("sparkline connects only adjacent measured samples and never invents a zero", () => {
  const geometry = sparklineGeometry([10, 20, null, null, 40, 30]);
  assert.equal(geometry.segments.length, 2);
  assert.deepEqual(
    geometry.segments[0].map((p) => p.x),
    [0, 20],
  );
  assert.deepEqual(
    geometry.segments[1].map((p) => p.x),
    [80, 100],
  );
  assert.equal(geometry.dots.length, 0);
  const ys = geometry.segments.flat().map((p) => p.y);
  assert.ok(ys.every((y) => y >= 0 && y <= 28));
});

test("sparkline needs at least two measured samples and tolerates flat series", () => {
  assert.deepEqual(sparklineGeometry([null, null, 5]), { segments: [], dots: [], measured: 1 });
  const flat = sparklineGeometry([7, 7, 7]);
  assert.equal(flat.segments.length, 1);
  assert.ok(flat.segments[0].every((p) => Number.isFinite(p.y)));
  assert.equal(sparklineGeometry([]).measured, 0);
});

test("overview passes the raw series with its gaps instead of filtering null samples out", () => {
  assert.doesNotMatch(overview, /flatMap\(\(point\) => point\.value === null/);
  assert.match(overview, /trend=\{card\.id === "paid_revenue"/);
  assert.match(metricCard, /sparklineGeometry/);
  assert.match(metricCard, /trend\?: \(number \| null\)\[\]/);
});
