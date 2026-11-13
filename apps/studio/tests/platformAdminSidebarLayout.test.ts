import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const nav = read("src/features/platform-admin/AdminNavigation.tsx");
const dashboard = read("src/features/platform-admin/PlatformAdminDashboard.tsx");
const drawerHook = read("src/features/platform-admin/useAdminNavDrawer.ts");
const mediaView = read("src/features/platform-admin/views/MediaOrdersView.tsx");
const css = require("postcss").parse(
  require("sass").compile(
    fileURLToPath(new URL("../src/features/platform-admin/platform-admin.scss", import.meta.url)),
  ).css,
);

const itemIds = [...nav.matchAll(/^ {2}\["([^"]+)",/gm)].map((m) => m[1]);
const groupsBlock = nav.slice(
  nav.indexOf("export const adminNavigationGroups"),
  nav.indexOf("] as const;", nav.indexOf("export const adminNavigationGroups")),
);
const groups = [...groupsBlock.matchAll(/label: "([^"]+)",\s*items: pick\(([^)]*)\)/g)].map(
  (m) => ({
    label: m[1],
    ids: [...m[2].matchAll(/"([^"]+)"/g)].map((id) => id[1]),
  }),
);

function declarations(selector: string, media: string | null) {
  const result: Record<string, string> = {};
  css.walkRules((rule: any) => {
    if (!rule.selectors.some((s: string) => s.replace(/"/g, "") === selector.replace(/"/g, "")))
      return;
    const parent = rule.parent;
    const query = parent.type === "atrule" && parent.name === "media" ? parent.params : null;
    if (query !== media) return;
    rule.walkDecls((decl: any) => {
      result[decl.prop] = decl.value;
    });
  });
  return result;
}

test("seven business groups place every one of the 23 views exactly once", () => {
  assert.equal(itemIds.length, 23);
  assert.deepEqual(
    groups.map((g) => g.label),
    [
      "Tổng quan",
      "Đơn hàng nội dung",
      "Khách hàng & hỗ trợ",
      "Doanh thu & thanh toán",
      "Phân tích",
      "Vận hành",
      "Hệ thống",
    ],
  );
  const placed = groups.flatMap((g) => g.ids);
  assert.equal(new Set(placed).size, placed.length, "a view appears in two groups");
  assert.deepEqual([...placed].sort(), [...itemIds].sort());
  assert.deepEqual(groups[1].ids, ["media-orders"]);
});

test("the design-only Stitch items are not invented: no realtime menu entry, no fake footer data", () => {
  assert.doesNotMatch(nav, /Thời gian thực/);
  assert.doesNotMatch(nav, /99\.98|SGN-01|ENTERPRISE/);
});

test("every menu item has a Lucide icon and no emoji is used in the navigation", () => {
  for (const id of itemIds) assert.match(nav, new RegExp(`(^|\\s)"?${id}"?: [A-Z]\\w+,`, "m"));
  assert.match(nav, /from "lucide-react"/);
  assert.doesNotMatch(nav, /\p{Extended_Pictographic}/u);
});

test("the sidebar and header brand use the official LIVENTO asset, unmodified and named", () => {
  assert.match(nav, /import liventoLogo from "\.\/livento-admin-brand"/);
  assert.match(nav, /aria-label="LIVENTO"/);
  assert.match(
    read("src/features/platform-admin/livento-admin-brand.ts"),
    /brand\/official\/livento-logoAsset-3\.svg/,
  );
  const logo = declarations(".platform-admin[data-theme] .platform-admin__nav-logo img", null);
  assert.equal(logo["object-fit"], "contain", "the portrait mark is scaled, never cropped");
  assert.equal(logo.width, "auto", "the mark is scaled by height so it is never stretched");
  assert.doesNotMatch(
    css.toString(),
    /nav-logo[^{]*\{[^}]*(filter|mix-blend-mode)/,
    "the official logo must not be recoloured",
  );
});

test("sidebar is the full viewport tall and sticky at desktop and tablet widths", () => {
  for (const media of ["(min-width: 1024px)", "(min-width: 768px) and (max-width: 1023px)"]) {
    const d = declarations(".platform-admin__navigation", media);
    assert.equal(d.position, "sticky", media);
    assert.equal(d.top, "0", media);
    assert.equal(d.height, "100dvh", media);
    assert.equal(d["min-height"], "100dvh", media);
    assert.equal(d["overflow-y"], "auto", media);
    assert.equal(d["overscroll-behavior-y"], "contain", media);
  }
  // The 100vh fallback must precede the 100dvh declaration in the source order.
  let fallback = false;
  css.walkRules(".platform-admin__navigation", (rule: any) => {
    const heights = rule.nodes.filter((n: any) => n.prop === "height").map((n: any) => n.value);
    if (heights.join() === "100vh,100dvh") fallback = true;
  });
  assert.ok(fallback, "height: 100vh fallback before 100dvh");
});

test("below 768px the sidebar is an off-canvas drawer with a scrim, not a full-width column", () => {
  const d = declarations(
    ".platform-admin[data-theme] .platform-admin__navigation",
    "(max-width: 767px)",
  );
  assert.equal(d.position, "fixed");
  assert.equal(d.transform, "translateX(-100%)");
  assert.equal(d.visibility, "hidden");
  assert.match(d.width, /min\(320px, 86vw\)/);
  const open = declarations(
    '.platform-admin[data-theme] .platform-admin__navigation[data-open="true"]',
    "(max-width: 767px)",
  );
  assert.equal(open.visibility, "visible");
  assert.match(nav, /platform-admin__nav-backdrop/);
  assert.match(drawerHook, /ADMIN_DRAWER_QUERY = "\(max-width: 767px\)"/);
});

test("the drawer keeps Escape, focus trap, focus return and inert background", () => {
  assert.match(drawerHook, /event\.key === "Escape"/);
  assert.match(drawerHook, /trapDrawerTab/);
  assert.match(drawerHook, /triggerRef\.current\?\.focus\(\)/);
  assert.match(dashboard, /useAdminNavDrawer\(authorized\)/);
  assert.match(dashboard, /aria-expanded=\{navDrawer\.open\}/);
  assert.match(dashboard, /aria-controls="admin-navigation-panel"/);
  assert.equal((dashboard.match(/inert=\{navDrawer\.modal\}/g) ?? []).length, 2);
  assert.match(nav, /id="admin-navigation-panel"/);
  assert.match(nav, /aria-label="Đóng menu quản trị"/);
});

test("the sidebar keeps its tap targets and readable type", () => {
  const button = declarations(
    ".platform-admin[data-theme] .platform-admin__navigation .platform-admin__navigation-groups button",
    null,
  );
  assert.equal(button["min-height"], "44px");
  assert.equal(button["font-size"], "0.9375rem");
  assert.equal(
    declarations(".platform-admin[data-theme] .platform-admin__nav-close", null).width,
    "44px",
  );
  assert.equal(
    declarations(".platform-admin[data-theme] .platform-admin__menu-button", null).width,
    "44px",
  );
});

test("sidebar search filters the existing menu locally and diacritic-insensitively", () => {
  assert.match(nav, /export const fold =/);
  assert.match(nav, /replace\(\/đ\/g, "d"\)/);
  assert.match(nav, /aria-label="Tìm mục quản trị"/);
  assert.match(nav, /Không có mục nào khớp/);
});

test("media orders add search, status quick filters and a drawer without new API calls or a priority field", () => {
  assert.match(mediaView, /aria-label="Lọc theo trạng thái"/);
  assert.match(mediaView, /aria-pressed=\{filters\.status === value\}/);
  assert.match(mediaView, /Tìm trong danh sách/);
  assert.match(mediaView, /role="dialog"/);
  assert.match(mediaView, /event\.key !== "Escape"/);
  assert.match(mediaView, /opener\.current\?\.focus\(\)/);
  assert.match(mediaView, /<div inert=\{Boolean\(selected\)\}>/);
  assert.doesNotMatch(mediaView, /priority|Ưu tiên/i);
  const apiCalls = [...mediaView.matchAll(/\bapi\.(\w+)\(/g)].map((m) => m[1]);
  assert.deepEqual(
    [...new Set(apiCalls)].sort(),
    [
      "claim",
      "decideFix",
      "deliver",
      "downloadUrl",
      "get",
      "list",
      "needsInfo",
      "refund",
      "uploadResults",
    ].sort(),
  );
});
