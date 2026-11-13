import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const media = read("src/features/platform-admin/views/MediaOrdersView.tsx");
const overview = read("src/features/platform-admin/views/OverviewView.tsx");
const overviewModel = read("src/features/platform-admin/views/overviewModel.ts");
const metricCard = read("src/features/platform-admin/components/MetricCard.tsx");
const trendChart = read("src/features/platform-admin/components/TrendChart.tsx");
const dashboard = read("src/features/platform-admin/PlatformAdminDashboard.tsx");
const shellScss = read("src/features/platform-admin/styles/_shell.scss");
const contracts = read("src/features/platform-admin/mediaOrderContracts.ts");
const css = require("postcss").parse(
  require("sass").compile(
    fileURLToPath(new URL("../src/features/platform-admin/platform-admin.scss", import.meta.url)),
  ).css,
);

const statuses = [
  ...contracts.slice(0, contracts.indexOf("] as const")).matchAll(/"([a-z_]+)",/g),
].map((m) => m[1]);

test("media order status is always text plus a tone, one tone per contract status", () => {
  assert.equal(statuses.length, 7);
  const tones = media.slice(
    media.indexOf("const statusTone"),
    media.indexOf("function StatusPill"),
  );
  for (const status of statuses) assert.ok(tones.includes(` ${status}: "`), status);
  assert.match(
    media,
    /<span className="platform-admin__status-pill" data-tone=\{statusTone\[status\]\}>\s*\{mediaStatusLabels\[status\]\}/,
  );
  assert.match(
    shellScss,
    /\.platform-admin__status-pill::before/,
    "a dot, so colour is never the only cue",
  );
});

test("media order tally is computed from the loaded page and labelled as local, never system-wide", () => {
  assert.match(media, /state\.data\.orders\.filter\(\(o\) => o\.status === status\)/);
  assert.match(media, /Trong trang đang xem:/);
  assert.match(media, /không phải tổng\s+toàn hệ thống/);
  assert.doesNotMatch(media, /total_count|totalCount|system_total/);
});

test("order progress is derived from the existing status only and closed orders get a note, not a fake tracker", () => {
  const reached = media.slice(
    media.indexOf("const progressReached"),
    media.indexOf("const progressHint"),
  );
  assert.deepEqual(
    [...reached.matchAll(/^ {2}([a-z_]+): \d,/gm)].map((m) => m[1]),
    ["new", "in_progress", "needs_info", "redo_in_progress", "delivered"],
  );
  assert.match(media, /Đơn đã đóng \(/);
  assert.match(media, /aria-current=\{state === "current" \? "step" : undefined\}/);
  assert.doesNotMatch(media, /priority|Ưu tiên/i);
});

test("media orders keep the new-tab file preview and add no request", () => {
  assert.match(media, /window\.open\(url, "_blank", "noopener,noreferrer"\)/);
  assert.doesNotMatch(media, /<video|<img|<iframe/);
  assert.doesNotMatch(media, /fetch\(|axios|XMLHttpRequest/);
  const calls = new Set([...media.matchAll(/\bapi\.([a-zA-Z]+)\(/g)].map((m) => m[1]));
  assert.deepEqual([...calls].sort(), [
    "claim",
    "decideFix",
    "deliver",
    "downloadUrl",
    "get",
    "list",
    "needsInfo",
    "refund",
    "uploadResults",
  ]);
});

test("Overview gives every card id an icon and keeps decorative icons out of the accessibility tree", () => {
  const ids = [
    ...overviewModel
      .slice(
        overviewModel.indexOf("export type OverviewCardID"),
        overviewModel.indexOf("export interface OverviewCardModel"),
      )
      .matchAll(/"([a-z_]+)"/g),
  ].map((m) => m[1]);
  assert.ok(ids.length >= 10);
  const icons = overview.slice(
    overview.indexOf("const cardIcons"),
    overview.indexOf("};", overview.indexOf("const cardIcons")),
  );
  for (const id of ids) assert.ok(icons.includes(` ${id}: `), id);
  assert.match(metricCard, /platform-admin__metric-card-icon"\s+aria-hidden="true"/);
  assert.match(
    metricCard,
    /data-kind=\{availability === "available" && value !== null \? "number" : "state"\}/,
  );
  assert.match(overview, /<CalendarRange aria-hidden="true"/);
});

test("KPI numbers never break mid-figure and status text is smaller than a figure", () => {
  const valueRules = css.nodes.filter(
    (n: any) =>
      n.type === "rule" && n.selector === ".platform-admin .platform-admin__metric-card-value",
  );
  assert.ok(valueRules.length >= 1);
  const last = valueRules.at(-1);
  const decl = (prop: string) => last.nodes.findLast((d: any) => d.prop === prop)?.value;
  assert.equal(decl("overflow-wrap"), "break-word");
  assert.match(decl("font-size"), /cqi/);
  assert.match(shellScss, /container-type: inline-size/);
  assert.match(shellScss, /metric-card-value\[data-kind="state"\][\s\S]*?font-size: 1\.125rem/);
});

test("fidelity styles keep content text at 14px or larger", () => {
  const sizes = [...shellScss.matchAll(/font-size:\s*([\d.]+)rem/g)].map((m) => Number(m[1]));
  assert.ok(sizes.length > 10);
  for (const size of sizes) assert.ok(size >= 0.875, `font-size ${size}rem is below 14px`);
  assert.doesNotMatch(shellScss, /font-size:\s*\d+px/);
});

test("trend charts fill their card and keep the data-table fallback", () => {
  assert.match(trendChart, /preserveAspectRatio="none"/);
  assert.match(trendChart, /Xem dữ liệu dạng bảng/);
  assert.match(trendChart, /platform-admin__chart-scroll/);
  assert.match(shellScss, /clamp\(140px, 16vw, 220px\)/);
});

test("pointer navigation does not frame the whole page; keyboard focus keeps the full ring", () => {
  assert.match(
    shellScss,
    /\.platform-admin__body:focus:not\(:focus-visible\)\s*\{\s*outline: none;/,
  );
  assert.match(
    read("src/features/platform-admin/styles/_accessibility.scss"),
    /\.platform-admin__body:focus\s*\{\s*outline: 3px solid var\(--pa-focus\)/,
  );
});

test("choosing a view in the phone drawer focuses content only after the drawer close has committed", () => {
  assert.match(dashboard, /const focusAfterDrawer = useRef\(false\)/);
  assert.match(dashboard, /focusAfterDrawer\.current = drawerWasModal\.current/);
  assert.match(
    dashboard,
    /if \(navDrawer\.open \|\| !focusAfterDrawer\.current\) return;\s*focusAfterDrawer\.current = false;\s*adminContentRef\.current\?\.focus\(\)/,
  );
});

test("toolbar is one row from 768px and the overview is a two-column grid from 1180px", () => {
  assert.match(
    shellScss,
    /@media \(min-width: 768px\)[\s\S]*?\.platform-admin__bar > \.platform-admin__header \{\s*display: contents;/,
  );
  assert.match(
    shellScss,
    /@media \(min-width: 1180px\)[\s\S]*?grid-template-areas:\s*"head head"\s*"kpi kpi"\s*"trend side"\s*"funnel funnel"/,
  );
});
