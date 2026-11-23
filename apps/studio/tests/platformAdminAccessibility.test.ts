import { parseAvatarList } from "../src/features/platform-admin/avatarContracts.ts";
import { parseLiveSessions, parseTtsEndpoint } from "../src/features/platform-admin/opsApi.ts";
import assert from "node:assert/strict";
import { parseAdminSessionCosts } from "../src/features/platform-admin/sessionCostContracts.ts";
import { parseAdminTenantCosts } from "../src/features/platform-admin/tenantCostContracts.ts";
import { parseRevenuePlans } from "../src/features/platform-admin/revenuePlansContracts.ts";
import { parseTeamOrderPage } from "../src/features/platform-admin/mediaOrderContracts.ts";
import { parsePlanList } from "../src/features/platform-admin/planAdminContracts.ts";
import { parseAuditRows } from "../src/features/platform-admin/auditRowsContracts.ts";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";
import * as contracts from "../src/features/platform-admin/contracts.ts";
import * as supportContracts from "../src/features/platform-admin/supportContracts.ts";
import * as operationsContracts from "../src/features/platform-admin/operationsContracts.ts";
import { rangeQuery } from "../src/features/platform-admin/query.ts";

const require = createRequire(import.meta.url);
const { endpoints, fixtureResponse } = require("../tools/fixtures/platform-admin-v2.cjs");

const dashboard = readFileSync(
  new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
  "utf8",
);
const styles = readFileSync(
  new URL("../src/features/platform-admin/platform-admin.scss", import.meta.url),
  "utf8",
);

// Compile the real stylesheet, including imported partials and media overrides.
// This is a sizing contract for Overview's single grid track, not a browser engine.
const overviewCSS = require("postcss").parse(
  require("sass").compile(
    fileURLToPath(new URL("../src/features/platform-admin/platform-admin.scss", import.meta.url)),
  ).css,
);

test("C3 desktop compact navigation hide outranks the label rule while mobile keeps compact navigation", () => {
  const rules: any[] = [];
  overviewCSS.walkRules((rule: any) => rules.push(rule));
  const media = (rule: any) => {
    const queries: string[] = [];
    for (let parent = rule.parent; parent; parent = parent.parent)
      if (parent.type === "atrule" && parent.name === "media") queries.push(parent.params);
    return queries;
  };
  const display = (rule: any) => rule.nodes.findLast((node: any) => node.prop === "display")?.value;
  const base = rules.find(
    (rule) => rule.selectors.includes(".platform-admin__navigation-compact") && !media(rule).length,
  );
  assert.equal(display(base), "grid", "compact selector is shown in the mobile base");
  const label = rules.find(
    (rule) => rule.selectors.includes(".platform-admin label") && !media(rule).length,
  );
  assert.equal(display(label), "grid", "exercise the actual competing label rule");
  // These plain selectors match the delivered nav > label.compact markup.
  // Count specificity lexicographically: classes first, then element names.
  const specificity = (selector: string) => [
    (selector.match(/\.[\w-]+/g) ?? []).length,
    (selector.replace(/\.[\w-]+/g, "").match(/\b[a-z][\w-]*\b/g) ?? []).length,
  ];
  const strongerThanLabel = (selector: string) => {
    const [classes, elements] = specificity(selector);
    const [labelClasses, labelElements] = specificity(".platform-admin label");
    return classes > labelClasses || (classes === labelClasses && elements > labelElements);
  };
  const hide = rules.find(
    (rule) =>
      display(rule) === "none" &&
      rule.selectors.some((selector: string) =>
        /^(?:\.platform-admin(?:__navigation)?\s+)?(?:label)?\.platform-admin__navigation-compact$/.test(
          selector,
        ),
      ) &&
      media(rule).includes("(min-width: 1024px)"),
  );
  assert.ok(hide, "compact navigation must have a desktop hide at the existing breakpoint");
  assert.ok(
    hide.selectors.some(strongerThanLabel),
    "desktop compact hide must outrank .platform-admin label (0,1,1), regardless of source order",
  );
  assert.deepEqual(
    media(hide),
    ["(min-width: 1024px)"],
    "hide must not apply on phone/tablet below 1024px",
  );
  const groups = rules.filter((rule) =>
    rule.selectors.includes(".platform-admin__navigation-groups"),
  );
  assert.ok(groups.some((rule) => !media(rule).length && display(rule) === "none"));
  assert.ok(
    groups.some((rule) => media(rule).includes("(min-width: 1024px)") && display(rule) === "grid"),
    "desktop grouped sidebar stays visible",
  );
});

test("desktop sidebar is sticky, viewport-height and independently scrollable with theme-safe scrollbars", () => {
  const declarations: Record<string, string> = {};
  overviewCSS.walkRules(".platform-admin__navigation", (rule: any) => {
    if (rule.parent.type === "atrule" && rule.parent.params === "(min-width: 1024px)")
      rule.walkDecls((decl: any) => {
        declarations[decl.prop] = decl.value;
      });
  });
  assert.equal(
    declarations.position,
    "sticky",
    "sidebar must remain visible while the document scrolls",
  );
  assert.equal(declarations.top, "0");
  assert.equal(declarations.height, "100dvh");
  assert.equal(declarations["min-height"], "100dvh");
  assert.equal(
    declarations["align-self"],
    "start",
    "do not stretch the sticky item over a long grid row",
  );
  assert.equal(declarations["overflow-y"], "auto");
  assert.equal(declarations["overscroll-behavior-y"], "contain");
  assert.equal(declarations["scrollbar-width"], "thin");
  assert.ok(declarations["scrollbar-color"]?.includes("var(--pa-"));
  let shellMinimum = "";
  overviewCSS.walkRules(".platform-admin.platform-admin--authenticated", (rule: any) => {
    rule.walkDecls("min-height", (decl: any) => {
      shellMinimum = decl.value;
    });
  });
  assert.equal(
    shellMinimum,
    "100dvh",
    "desktop shell minimum must outrank the later .platform-admin base rule",
  );
});

test("Admin header and action controls preserve the shared 44px alignment contract", () => {
  const declarations = (selector: string) => {
    const result: Record<string, string> = {};
    overviewCSS.walkRules(selector, (rule: any) =>
      rule.walkDecls((decl: any) => {
        result[decl.prop] = decl.value;
      }),
    );
    return result;
  };
  assert.equal(declarations(".platform-admin__header-actions")["align-items"], "center");
  assert.equal(declarations(".platform-admin .platform-admin__theme-control").width, "44px");
  assert.equal(declarations(".platform-admin .platform-admin__theme-control").height, "44px");
  assert.equal(declarations(".platform-admin__header-actions > button")["min-height"], "44px");
  assert.equal(declarations(".platform-admin__filters")["align-items"], "end");
});

test("navigation selection preserves box geometry and motion includes entry, hover and pressed feedback", () => {
  overviewCSS.walkRules(
    '.platform-admin__navigation-groups button[aria-current="page"]',
    (rule: any) => {
      rule.walkDecls((decl: any) =>
        assert.ok(
          !/^(padding|border-.*width|font-weight)/.test(decl.prop),
          `selection must not change geometry: ${decl.prop}`,
        ),
      );
    },
  );
  for (const selector of [
    ".platform-admin__view",
    '.platform-admin [role="tabpanel"]:not([hidden])',
  ]) {
    let entry = false;
    overviewCSS.walkRules((rule: any) => {
      if (
        rule.selectors.some(
          (value: string) => value.replace(/["']/g, "") === selector.replace(/["']/g, ""),
        )
      )
        rule.walkDecls("animation", (decl: any) => {
          const duration = /platform-admin-enter ([\d.]+)(ms|s)/.exec(decl.value);
          const milliseconds = duration
            ? Number(duration[1]) * (duration[2] === "s" ? 1000 : 1)
            : 0;
          entry ||= milliseconds >= 120 && milliseconds <= 180;
        });
    });
    assert.ok(entry, `brief content entry animation missing: ${selector}`);
  }
  assert.ok(/&:hover|__metric-card:hover/.test(styles), "cards need visible hover feedback");
  assert.ok(
    /transform\s+160ms/.test(styles),
    "pressed feedback must transition without changing layout",
  );
  assert.ok(/@keyframes platform-admin-enter/.test(styles));
});

test("visual checker asserts long-page sidebar, responsive visibility, theme roundtrip, hover and zero reduced motion", () => {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  );
  for (const helper of ["sidebarViewport", "shellPolish", "themeRoundTrip", "reducedMotionIsZero"])
    assert.ok(
      checker.includes(`async function ${helper}(`),
      `missing browser assertion helper ${helper}`,
    );
  for (const evidence of [
    "scrollHeight",
    "scrollTop",
    "scrollY",
    "position",
    "minHeight",
    "backgroundColor",
    "transitionDuration",
    "animationDuration",
  ])
    assert.ok(checker.includes(evidence), `missing measured browser property ${evidence}`);
  assert.ok(checker.includes("width >= 1024"), "sidebar breakpoint must be browser-asserted");
});

test("sidebar browser assertions reject nonsticky, short, displaced, transparent and uncovered left columns", () => {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  );
  const start = checker.indexOf("function assertSidebarViewport(");
  const end = checker.indexOf("async function sidebarViewport(", start);
  assert.ok(start >= 0 && end > start, "browser geometry assertions must exist");
  const verify = runInNewContext(`${checker.slice(start, end)}; assertSidebarViewport`, { assert });
  const valid = {
    position: "sticky",
    overflowY: "auto",
    scrollbarWidth: "thin",
    top: 0,
    height: 560,
    viewport: 560,
    minHeight: "560px",
    backgroundColor: "rgb(255, 255, 255)",
    coversBottom: true,
  };
  verify(valid);
  for (const defect of [
    { position: "static" },
    { overflowY: "visible" },
    { scrollbarWidth: "auto" },
    { top: -100 },
    { height: 480 },
    { minHeight: "0px" },
    { backgroundColor: "rgba(0, 0, 0, 0)" },
    { coversBottom: false },
  ])
    assert.throws(() => verify({ ...valid, ...defect }), { code: "ERR_ASSERTION" });
});

test("reduced-motion browser checker rejects transitions and animations on elements and pseudo-elements", async () => {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  );
  const start = checker.indexOf("async function reducedMotionIsZero(");
  const end = checker.indexOf("async function shellPolish(", start);
  assert.ok(start >= 0 && end > start, "reduced-motion assertions must exist");
  let defect = "",
    media = "";
  const root = {
    className: "platform-admin",
    querySelectorAll: () => [{ className: "platform-admin__view" }],
  };
  const verify = runInNewContext(`${checker.slice(start, end)}; reducedMotionIsZero`, {
    assert,
    getComputedStyle: (_el: unknown, pseudo: string) => ({
      transitionDuration: defect === `transition/${pseudo}` ? "0s, 0.16s" : "0s",
      animationDuration: defect === `animation/${pseudo}` ? "0.16s" : "0s",
    }),
  });
  const page = {
    emulateMedia: async ({ reducedMotion }: { reducedMotion: string }) => {
      media = reducedMotion;
    },
    locator: (selector: string) => {
      assert.equal(selector, ".platform-admin");
      return { evaluate: (run: (el: unknown) => unknown) => run(root) };
    },
  };
  await verify(page);
  assert.equal(media, "reduce");
  for (const kind of ["transition", "animation"])
    for (const pseudo of [null, "::before", "::after"]) {
      defect = `${kind}/${pseudo}`;
      await assert.rejects(verify(page), { code: "ERR_ASSERTION" });
    }
});

function overviewSizing(width: number, rootSize = 16, implicitTrack = false) {
  function declarations(selector: string) {
    const result: Record<string, string> = {};
    overviewCSS.walkRules((rule: any) => {
      if (!rule.selectors.includes(selector)) return;
      for (let parent = rule.parent; parent; parent = parent.parent) {
        if (parent.type !== "atrule") continue;
        assert.equal(parent.name, "media");
        const bounds = [...parent.params.matchAll(/(min|max)-width:\s*(\d+)px/g)];
        if (
          bounds.some(([, bound, value]: string[]) =>
            bound === "min" ? width < Number(value) : width > Number(value),
          )
        )
          return;
      }
      rule.walkDecls((decl: any) => {
        result[decl.prop] = decl.value;
      });
    });
    return result;
  }
  const overview = declarations(".platform-admin__overview");
  const body = declarations(".platform-admin__body");
  const scroll = declarations(".platform-admin__table-scroll");
  const table = declarations(".platform-admin__business-data .platform-admin__table-scroll table");
  assert.equal(overview.display, "grid");
  assert.equal(scroll["overflow-x"], "auto");
  assert.equal(
    declarations(".platform-admin__business-data .platform-admin__table-scroll")["max-width"],
    "100%",
  );
  assert.match(table["min-width"], /^\d+(?:\.\d+)?rem$/);
  assert.match(scroll.border, /^1px solid /);
  assert.match(body["padding-inline"], /^\d+px$/);
  // The funnel's table minimum contributes through its non-scrolling section
  // to the implicit auto track, including the scroll region's two 1px borders.
  const tableMinimum = parseFloat(table["min-width"]) * rootSize;
  const minContent = tableMinimum + 2;
  const padding = parseFloat(body["padding-inline"]);
  const available = width - 2 * padding;
  const track = implicitTrack ? "none" : overview["grid-template-columns"] || "none";
  assert.ok(
    ["none", "auto", "1fr", "minmax(0, 1fr)"].includes(track),
    `unmodelled track: ${track}`,
  );
  const trackWidth = track === "minmax(0, 1fr)" ? available : Math.max(available, minContent);
  return {
    documentWidth: Math.max(width, padding + trackWidth),
    scrollClientWidth: trackWidth - 2,
    tableMinimum,
  };
}

test("Overview contains the funnel's intrinsic table width at 320px and resized text", () => {
  for (const width of [320, 390, 768]) {
    for (const rootSize of [16, 32]) {
      const sizing = overviewSizing(width, rootSize);
      assert.equal(
        sizing.documentWidth,
        width,
        `Overview document overflow at ${width}px / ${rootSize}px text`,
      );
      assert.ok(
        sizing.tableMinimum > sizing.scrollClientWidth,
        "wide funnel remains scrollable inside its region",
      );
    }
  }
});

test("Overview sizing regression detects the host's implicit auto-track failure", () => {
  // Removing the explicit track restores the original CSS initial value. This
  // predicts the saved host failure.png width: 12px + (48rem + 2px) = 782px.
  const broken = overviewSizing(320, 16, true);
  assert.equal(broken.documentWidth, 782);
  assert.ok(broken.documentWidth > 320);
  assert.equal(
    broken.scrollClientWidth,
    broken.tableMinimum,
    "the unconstrained region cannot contain the overflow",
  );
});

test("business and analytics ranges support twelve months without widening operational dashboard reads", () => {
  assert.match(dashboard, /AdminRangePreset/);
  assert.match(dashboard, /rangeQuery\(rangePreset/);
  assert.match(dashboard, /value="12m"/);
  assert.match(dashboard, /12 tháng qua/);
  assert.match(dashboard, /operationalView/);
  assert.match(dashboard, /"31d"/);
  assert.doesNotMatch(dashboard, /timeWindow\(8760\)|setHours\(8760\)/);
});

function annualRangeHarness(defect = "") {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  );
  const state = { requests: [] as { endpoint: string; url: string }[], page: {} };
  // Legacy operational window the delivered callbacks commit. The legacy
  // /platform-admin/dashboard read is withheld before HTTP, so this is a recorded
  // state value and never a request.
  const operationalWindows: { from: string; to: string }[] = [];
  const context: Record<string, any> = {
    rangePreset: "day",
    activeView: "overview",
    rangeQuery,
    setRangePreset: (value: string) => {
      context.rangePreset = value;
    },
    // The calendar periods added setBucketChoice; the base range is what a preset sets.
    setBucketChoice: () => {},
    setV2Base: (range: { from: string; to: string; bucket: string }) => {
      const bucket = defect === "bucket" ? "day" : range.bucket;
      state.requests.push({
        endpoint: "revenue",
        url: `https://fixture.invalid/revenue?from=${range.from}&to=${range.to}&bucket=${bucket}`,
      });
    },
    setWindowRange: (range: { from: string; to: string }) => {
      operationalWindows.push({
        from: defect === "window" ? "2020-01-01T00:00:00Z" : range.from,
        to: range.to,
      });
      if (defect === "legacy")
        state.requests.push({ endpoint: "dashboard", url: "https://fixture.invalid/dashboard" });
    },
    resetScopedOffsets: () => {},
    setActiveView: (view: string) => {
      context.activeView = view;
    },
    window: { requestAnimationFrame: () => {} },
  };
  const operational = dashboard.match(/function operationalView\([\s\S]*?\n\}/)?.[0];
  const presetOf = dashboard.match(/const operationalPresetOf = [^;]*;/)?.[0];
  const callbacks = dashboard.match(
    /function applyRangePreset\([\s\S]*?\n  \}\s*function changeAdminView\([\s\S]*?\n  \}/,
  )?.[0];
  const disabled = dashboard.match(/<option\s+value="12m"\s+disabled=\{([^}]+)\}/)?.[1];
  assert.ok(operational && presetOf && callbacks && disabled);
  const vm = runInNewContext(
    `${stripTypeScriptTypes(operational + "\n" + presetOf + "\n" + callbacks)}; ({ operationalView, applyRangePreset, changeAdminView })`,
    context,
  );
  const period = {
    // The annual selection itself issues the V2 business read through setV2Range.
    selectOption: async (preset: string) => {
      vm.applyRangePreset(preset);
    },
    inputValue: async () => (defect === "selection" ? "12m" : context.rangePreset),
    isEnabled: async () => true,
    locator: (selector: string) => option(selector),
  };
  function option(selector: string) {
    assert.equal(selector, 'option[value="12m"]');
    return {
      // Installed Playwright follows this option's enclosing label to the enabled select.
      isDisabled: async () => false,
      evaluate: async (fn: (el: { disabled: boolean }) => unknown) =>
        fn({ disabled: defect === "disabled" ? false : runInNewContext(disabled!, context) }),
    };
  }
  state.page = {
    // Operational views render the disabled state instead of the withheld legacy read.
    locator: (selector: string) => {
      if (selector !== ".platform-admin__state--disabled") return option(selector);
      return {
        getByRole: (role: string, options: { name: string; exact: boolean }) => {
          assert.equal(role, "heading");
          assert.equal(options.name, "Chức năng chưa được bật");
          assert.equal(options.exact, true);
          return {
            waitFor: async () =>
              assert.ok(
                vm.operationalView(context.activeView),
                "disabled state belongs to operational views",
              ),
          };
        },
      };
    },
    // The credit-costs view explains that its withheld legacy aggregate has no figures.
    getByText: (text: string, options: { exact: boolean }) => {
      assert.equal(text, "Số liệu tổng hợp ví chưa có");
      assert.equal(options.exact, false);
      return {
        waitFor: async () =>
          assert.equal(context.activeView, "credit-costs", "withheld note belongs to credit costs"),
      };
    },
    getByRole: (role: string, options: { name: string; exact: boolean }) => {
      assert.equal(role, "combobox");
      assert.equal(options.name, "Khoảng thời gian");
      assert.equal(options.exact, true);
      return period;
    },
  };
  const run = runInNewContext(
    `${checker.slice(checker.indexOf("async function annualRangeChecks("), checker.indexOf("async function customerCareChecks("))}; annualRangeChecks`,
    {
      assert,
      URL,
      settle: async () => {},
      navigate: async (_state: object, view: string) => vm.changeAdminView(view),
    },
  );
  return async () => {
    await run(state);
    // Operational reads stay bounded without any legacy dashboard request existing.
    assert.equal(
      state.requests.some((r) => r.endpoint === "dashboard"),
      false,
      "no legacy dashboard request is sent",
    );
    assert.ok(operationalWindows.length > 0, "annual selection commits an operational window");
    for (const { from, to } of operationalWindows)
      assert.ok(
        Date.parse(to) - Date.parse(from) <= 31 * 86_400_000,
        "operational window must stay within 31 days",
      );
  };
}

test("M8 annual range UI check accepts native disabled options inside an enabled labelled select", async () => {
  // Execute the delivered UI callbacks and browser checker. Native DOM/popup behavior
  // is doubled here; the fixture-backed host gate owns real Chromium execution.
  await annualRangeHarness()();
});

for (const [defect, message] of [
  ["disabled", /annual option disabled/],
  ["selection", /annual selection coerces to 31d/],
  ["bucket", /annual business request uses monthly buckets/],
  ["legacy", /withheld legacy dashboard request/],
  ["window", /operational window must stay within 31 days/],
] as const)
  test(`M8 annual range UI check rejects a broken ${defect}`, async () => {
    await assert.rejects(annualRangeHarness(defect)(), message);
  });

test("M8 Users filter requires the exact named combobox and fails closed on a lost name", async () => {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  );
  const users = readFileSync(
    new URL("../src/features/platform-admin/views/UsersView.tsx", import.meta.url),
    "utf8",
  );
  const label = users
    .match(/<label>[\s\S]*?<\/label>/g)
    ?.find((text) => text.includes("filters.state"));
  assert.ok(label);
  const accessibleName = label
    .replace(/<select[\s\S]*<\/select>/, "")
    .replace(/<\/?label>/g, "")
    .trim();
  assert.equal(accessibleName, "Trạng thái tài khoản");
  assert.match(label, /<select\s+value=\{filters.state \?\? ""\}/);
  for (const value of ["", "active", "inactive"])
    assert.ok(label.includes(`<option value="${value}">`));
  const start = checker.indexOf(
    'await navigate(state, "users");',
    checker.indexOf("await annualRangeChecks(state);"),
  );
  const end = checker.indexOf('await navigate(state, "survey");', start);
  assert.ok(start >= 0 && end > start, "Users behavior block must exist");
  const run = runInNewContext(
    `(async (state) => { const { page } = state; ${checker.slice(start, end)} })`,
    {
      assert,
      URL,
      settle: async () => {},
      navigate: async (_state: object, view: string) => assert.equal(view, "users"),
    },
  );
  const runWithName = async (name: string, emitRequest = true) => {
    const requests: { endpoint: string; url: string }[] = [];
    let selected = false;
    await run({
      requests,
      page: {
        getByLabel: () => {
          throw new Error("wrapping-label text includes select options");
        },
        getByRole: (role: string, options: { name: string; exact: boolean }) => {
          assert.equal(role, "combobox");
          assert.equal(options.name, "Trạng thái tài khoản");
          assert.equal(options.exact, true);
          assert.equal(name, options.name, "Users accessible name must match exactly");
          return {
            selectOption: async (value: string) => {
              assert.equal(value, "inactive");
              selected = true;
              if (emitRequest)
                requests.push({
                  endpoint: "users",
                  url: `https://fixture.invalid/users?state=${value}`,
                });
            },
          };
        },
        getByText: (text: string, options: { exact: boolean }) => {
          assert.equal(text, "Thanh toán gần nhất (giờ Việt Nam)");
          assert.equal(options.exact, true);
          return { waitFor: async () => assert.ok(selected) };
        },
      },
    });
    assert.ok(selected, "checker must select the inactive account state");
  };
  // Execute the delivered Users block; native accessible-name computation is host-owned.
  await runWithName(accessibleName);
  for (const name of ["", "Sai nhãn", `${accessibleName} khác`])
    await assert.rejects(runWithName(name), /Users accessible name must match exactly/);
  await assert.rejects(runWithName(accessibleName, false), { code: "ERR_ASSERTION" });
});

test("M8 Survey selectors require exact named comboboxes and fail closed on lost names", async () => {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  ).replace(/\r\n/g, "\n");
  const panel = readFileSync(
    new URL("../src/features/platform-admin/views/SurveyContactsPanel.tsx", import.meta.url),
    "utf8",
  );
  const names = { channel: "Kênh liên hệ", cohort: "Nhóm khảo sát" };
  const cohorts = [
    "low_rating",
    "active_studio",
    "new_customer",
    "paying_customer",
    "feedback_followup",
  ];
  for (const key of ["channel", "cohort"] as const) {
    const label = panel
      .match(/<label>[\s\S]*?<\/label>/g)
      ?.find((text) => text.includes(`value={selection.${key}}`));
    assert.ok(label, `native ${key} select must use view selection state`);
    assert.equal(
      label
        .replace(/<select[\s\S]*<\/select>/, "")
        .replace(/<\/?label>/g, "")
        .trim(),
      names[key],
    );
    assert.ok(label.includes(`onSelectionChange({`));
    assert.ok(label.includes(`${key}: event.target.value`));
    const values = [...label.matchAll(/<option value="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(values.sort(), (key === "channel" ? ["email", "phone"] : [...cohorts]).sort());
  }
  assert.match(dashboard, /channel: "email", cohort: "feedback_followup"/);
  assert.match(
    dashboard,
    /<SurveyContactsPanel[^>]*selection=\{surveySelection\}[^>]*onSelectionChange=\{changeSurveySelection\}/,
  );
  const start = checker.indexOf(
    'await navigate(state, "survey");',
    checker.indexOf("await annualRangeChecks(state);"),
  );
  const end = checker.indexOf(
    '      await navigate(state, "feedback");\n      await page\n        .getByRole("navigation", { name: "Phân trang góp ý" })',
    start,
  );
  assert.ok(start >= 0 && end > start, "Survey behavior block must exist");
  const maskedEmail = "s***@e***.invalid",
    maskedPhone = "+84***00";
  const run = runInNewContext(
    `(async (state) => { const { page } = state; ${checker.slice(start, end)} })`,
    {
      assert,
      URL,
      maskedEmail,
      maskedPhone,
      settle: async () => {},
      navigate: async (_state: object, view: string) => assert.equal(view, "survey"),
    },
  );
  async function exercise(lostName = "", defect = "") {
    let channel = "email",
      cohort = "feedback_followup",
      offset = 0;
    const selections: string[] = [];
    const requests: { endpoint: string; url: string }[] = [];
    await run({
      requests,
      page: {
        getByLabel: () => {
          throw new Error("wrapping-label text includes select options");
        },
        locator: (selector: string) => {
          assert.equal(selector, 'section[aria-labelledby="admin-survey-contacts-title"]');
          return {
            textContent: async () =>
              defect === "pii"
                ? `${maskedEmail} ${maskedPhone}`
                : channel === "email"
                  ? maskedEmail
                  : maskedPhone,
          };
        },
        getByRole: (role: string, options: { name: string; exact?: boolean }) => {
          if (role === "navigation") {
            assert.equal(options.name, "Phân trang ứng viên khảo sát");
            return {
              getByRole: (childRole: string, childOptions: { name: string }) => {
                assert.equal(childRole, "button");
                assert.equal(childOptions.name, "Trang sau");
                return {
                  click: async () => {
                    offset = 25;
                  },
                };
              },
            };
          }
          assert.equal(role, "combobox");
          assert.equal(options.exact, true);
          const key = options.name === names.channel ? "channel" : "cohort";
          assert.equal(options.name, names[key]);
          assert.notEqual(lostName, key, `${key} accessible name must match exactly`);
          return {
            selectOption: async (value: string) => {
              if (key === "channel") channel = value;
              else cohort = value;
              offset = 0;
              selections.push(`${key}:${value}`);
              if (defect !== "request")
                requests.push({
                  endpoint: "survey-contacts",
                  url: `https://fixture.invalid/survey-contacts?channel=${channel}&cohort=${cohort}`,
                });
            },
          };
        },
        getByText: (text: string, options: { exact: boolean }) => {
          assert.equal(options.exact, true);
          return { waitFor: async () => assert.equal(text, `Trang ứng viên ${offset / 25 + 1}`) };
        },
      },
    });
    assert.deepEqual(selections, [
      "channel:phone",
      ...cohorts.map((value) => `cohort:${value}`),
      "channel:email",
    ]);
  }
  // Execute the delivered Survey block; real Chromium accessible names remain host-owned.
  await exercise();
  for (const key of ["channel", "cohort"])
    await assert.rejects(exercise(key), new RegExp(`${key} accessible name must match exactly`));
  for (const defect of ["request", "pii"])
    await assert.rejects(exercise("", defect), { code: "ERR_ASSERTION" });
});

test("M8 Feedback follow-up requires the exact named combobox and preserves page reset/request", async () => {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  ).replace(/\r\n/g, "\n");
  const feedback = readFileSync(
    new URL("../src/features/platform-admin/views/FeedbackView.tsx", import.meta.url),
    "utf8",
  );
  const label = feedback
    .match(/<label>[\s\S]*?<\/label>/g)
    ?.find((text) => text.includes("value={filters.follow_up"));
  assert.ok(label);
  const accessibleName = label
    .replace(/<select[\s\S]*<\/select>/, "")
    .replace(/<\/?label>/g, "")
    .trim();
  assert.equal(accessibleName, "Đồng ý liên hệ lại");
  assert.match(
    label,
    /value=\{filters.follow_up === undefined \? "" : String\(filters.follow_up\)\}/,
  );
  assert.deepEqual(
    [...label.matchAll(/<option value="([^"]*)">([^<]+)<\/option>/g)].map((match) => [
      match[1],
      match[2],
    ]),
    [
      ["", "Tất cả"],
      ["true", "Đồng ý"],
      ["false", "Không đồng ý"],
    ],
  );
  const callback = dashboard.match(/function changeFeedbackFilters\([\s\S]*?\n  \}/)?.[0];
  const onChange = label.match(/onChange=\{([\s\S]*?)\n            \}/)?.[1];
  assert.ok(callback && onChange);
  const start = checker.indexOf(
    '      await page\n        .getByRole("navigation", { name: "Phân trang góp ý" })',
    checker.indexOf("await annualRangeChecks(state);"),
  );
  const end = checker.indexOf("      await noOverflow(page);", start);
  assert.ok(start >= 0 && end > start, "Feedback behavior block must exist");
  const run = runInNewContext(
    `(async (state) => { const { page } = state; ${checker.slice(start, end)} })`,
    { assert, URL, settle: async () => {} },
  );
  async function exercise(name = accessibleName, defect = "") {
    let offset = 0,
      filters: { follow_up?: boolean } = {};
    const requests: { endpoint: string; url: string }[] = [];
    const changeFilters = runInNewContext(
      `${stripTypeScriptTypes(callback!)}; changeFeedbackFilters`,
      {
        setFeedbackFilters: (value: typeof filters) => {
          filters = value;
        },
        setFeedbackOffset: (value: number) => {
          if (defect !== "reset") offset = value;
        },
      },
    );
    const change = runInNewContext(`(${onChange})`, { filters, onFiltersChange: changeFilters });
    let selected = false;
    await run({
      requests,
      page: {
        getByLabel: () => {
          throw new Error("wrapping-label text includes select options");
        },
        getByRole: (role: string, options: { name: string; exact?: boolean }) => {
          if (role === "navigation") {
            assert.equal(options.name, "Phân trang góp ý");
            return {
              getByRole: (childRole: string, child: { name: string }) => {
                assert.equal(childRole, "button");
                assert.equal(child.name, "Trang sau");
                return {
                  click: async () => {
                    offset = 25;
                  },
                };
              },
            };
          }
          assert.equal(role, "combobox");
          assert.equal(options.name, "Đồng ý liên hệ lại");
          assert.equal(options.exact, true);
          assert.equal(name, options.name, "Feedback accessible name must match exactly");
          return {
            selectOption: async (value: string) => {
              assert.equal(value, "false");
              selected = true;
              change({ target: { value } });
              assert.equal(filters.follow_up, false);
              if (defect !== "request")
                requests.push({
                  endpoint: "feedback",
                  url: `https://fixture.invalid/feedback?follow_up=${filters.follow_up}&offset=${offset}`,
                });
            },
          };
        },
        getByText: (text: string, options: { exact: boolean }) => {
          assert.equal(options.exact, true);
          return {
            waitFor: async () =>
              assert.equal(text, `Trang ${offset / 25 + 1}`, "Feedback page must reset"),
          };
        },
      },
    });
    assert.ok(selected);
  }
  await exercise();
  for (const name of ["", "Sai nhãn", `${accessibleName} khác`])
    await assert.rejects(exercise(name), /Feedback accessible name must match exactly/);
  await assert.rejects(exercise(accessibleName, "reset"), /Feedback page must reset/);
  await assert.rejects(exercise(accessibleName, "request"), { code: "ERR_ASSERTION" });
});

test("admin stylesheet covers keyboard, forced colors, reduced motion and commercial typography", () => {
  assert.match(styles, /font-family:\s*var\(--lv-font-sans\)/);
  assert.match(styles, /:focus-visible[\s\S]*outline:\s*3px/);
  assert.match(styles, /platform-admin__skip-link/);
  assert.match(styles, /forced-colors:\s*active/);
  assert.match(styles, /prefers-reduced-motion:\s*reduce/);
  assert.match(styles, /min-height:\s*44px/);
});

test("responsive rules cover narrow phone, tablet and wide desktop without relying on hover", () => {
  assert.match(styles, /max-width:\s*390px/);
  assert.match(styles, /min-width:\s*768px/);
  assert.match(styles, /max-width:\s*1280px/);
  assert.match(styles, /overflow-wrap:\s*anywhere/);
  assert.doesNotMatch(
    styles,
    /\.platform-admin[^\n]*:hover[^\{]*\{[^\}]*display:\s*(?:block|grid|flex)/s,
  );
});

test("new business tables keep contact text wrapping inside named scroll regions with visible headers", () => {
  const table = readFileSync(
    new URL("../src/features/platform-admin/components/DataTable.tsx", import.meta.url),
    "utf8",
  );
  assert.match(table, /role="region"/);
  assert.match(table, /aria-label=\{label\}/);
  assert.match(table, /tabIndex=\{0\}/);
  for (const name of [
    "UsersView",
    "FeedbackView",
    "SurveyContactsPanel",
    "RevenueView",
    "DataQualityView",
  ]) {
    const source = readFileSync(
      new URL(`../src/features/platform-admin/views/${name}.tsx`, import.meta.url),
      "utf8",
    );
    assert.match(source, /platform-admin__business-data/);
    assert.match(source, /platform-admin__wrap-text/);
  }
  assert.match(
    styles,
    /\.platform-admin__business-data\s+\.platform-admin__table-scroll\s*\{[^}]*overflow-x:\s*auto/s,
  );
  assert.match(
    styles,
    /\.platform-admin__business-data\s+\.platform-admin__table-scroll\s+td\s*\{[^}]*white-space:\s*normal/s,
  );
  assert.match(
    styles,
    /\.platform-admin__business-data\s+\.platform-admin__table-scroll\s+thead\s*\{[^}]*position:\s*static/s,
  );
});

test("M6 desktop navigation groups the sixteen destinations in the approved order", () => {
  const navigation = readFileSync(
    new URL("../src/features/platform-admin/AdminNavigation.tsx", import.meta.url),
    "utf8",
  );
  for (const group of [
    "Tổng quan",
    "Đơn hàng nội dung",
    "Khách hàng & hỗ trợ",
    "Doanh thu & thanh toán",
    "Phân tích",
    "Vận hành",
    "Hệ thống",
  ])
    assert.ok(navigation.includes(group), `missing navigation group: ${group}`);
  assert.match(navigation, /aria-labelledby=/);
  assert.match(navigation, /aria-current=/);
  assert.match(navigation, /<optgroup/);
});

test("M7 native controls declare the resolved Admin theme locally", () => {
  const tokens = readFileSync(
    new URL("../src/features/platform-admin/styles/_tokens.scss", import.meta.url),
    "utf8",
  );
  for (const theme of ["light", "dark"])
    assert.match(
      tokens,
      new RegExp(`\\[data-theme="${theme}"\\]\\s*\\{[^}]*color-scheme:\\s*${theme}`),
    );
});

test("M7 header actions allow logout text reflow and keep the theme icon at 44px", () => {
  assert.doesNotMatch(styles, /min-width:\s*max-content/);
  assert.ok(/\.platform-admin__header-actions\s*\{[^}]*align-items:\s*center/.test(styles));
  assert.ok(/\.platform-admin__theme-control\s*\{[^}]*width:\s*44px/.test(styles));
  assert.ok(
    !styles.includes("platform-admin__theme-options"),
    "remove obsolete three-choice styling",
  );
});

test("M8 delivered visual checker covers route-specific fixtures and the full viewport/theme matrix", () => {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  );
  assert.ok(
    checker.includes("[320, 390, 768, 1024, 1280, 1440, 1920, 2560]"),
    "expanded eight-width matrix",
  );
  assert.match(checker, /\["light", "dark"\]/);
  assert.match(checker, /fixtureResponse/);
  assert.doesNotMatch(checker, /must not request individual customer/);
});

test("M8 customer-care matrix opens management with the keyboard before skip-link assertions", () => {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  );
  const matrix = checker.slice(checker.indexOf("async function routeMatrix("));
  const start = matrix.indexOf('if (view === "customer-care") {');
  const end = matrix.indexOf('if (view === "overview") {', start);
  assert.ok(start >= 0 && end > start, "customer-care matrix block must exist");
  const customerCare = matrix.slice(start, end);
  assert.doesNotMatch(
    customerCare,
    /\.click\(/,
    "keep pointer modality out of the keyboard check sequence",
  );
  assert.match(
    customerCare,
    /getByText\("Quản lý hồ sơ", \{ exact: true \}\)\.focus\(\);\s*await state\.page\.keyboard\.press\("(?:Enter|Space)"\);\s*await keyboardAndTargets\(state\.page\);/,
    "focus and activate the summary with the keyboard before testing the skip link",
  );
});

test("M8 period theme check requires the exact named combobox and fails closed on a lost label", async () => {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  );
  const themeIs = runInNewContext(
    `${checker.slice(checker.indexOf("async function themeIs("), checker.indexOf("async function keyboardAndTargets("))}; themeIs`,
    { assert },
  );
  // Exercise the real checker function without starting its servers/browser.
  // This double enforces the locator contract; host Chromium verifies the DOM name.
  const pageForName = (accessibleName: string, controlTheme = "light") => ({
    waitForFunction: async () => {},
    locator: (selector: string) => {
      assert.equal(selector, ".platform-admin", "only the root theme may use a CSS locator");
      return { evaluate: async () => "light" };
    },
    getByLabel: () => {
      throw new Error("exact label text includes the nested select options");
    },
    getByRole: (role: string, options: { name: string; exact: boolean }) => {
      assert.equal(role, "combobox");
      assert.equal(options.name, "Khoảng thời gian");
      assert.equal(options.exact, true);
      return {
        evaluate: async () => {
          assert.equal(accessibleName, options.name, "period accessible name must match");
          return controlTheme;
        },
      };
    },
  });
  await themeIs(pageForName("Khoảng thời gian"), "light");
  for (const name of ["", "Sai nhãn", "Khoảng thời gian khác"])
    await assert.rejects(themeIs(pageForName(name), "light"), /period accessible name must match/);
  await assert.rejects(themeIs(pageForName("Khoảng thời gian", "dark"), "light"));
  assert.doesNotMatch(checker, /getByLabel\("Khoảng thời gian"/);
});

async function exerciseRaceCapture(kind: string, timing: string, defect = "") {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  );
  const start = checker.indexOf("async function raceChecks(");
  const end = checker.indexOf('  await check("expiry clears rendered admin evidence"', start);
  assert.ok(start >= 0 && end > start, "delivered race checks must exist");
  let handler: (route: any, endpoint: string) => unknown;
  let captured = false,
    changed = false,
    released = false,
    privacyChecked = false,
    closed = false;
  let drawerOpened = false;
  let captureCalls = 0;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  // Identity/filter hold the V2 overview read; the legacy dashboard read is withheld.
  const endpoint = kind === "view" ? "users" : "overview";
  const request = (path = endpoint, identity = "operator-race", hours = 24) => ({
    request: () => ({
      url: () =>
        `https://fixture.invalid/api/v1/platform-admin/${path}?from=2026-10-01T00:00:00Z&to=2026-10-${hours === 24 ? "02" : "08"}T00:00:00Z`,
      headers: () => ({ authorization: `Bearer ${identity}` }),
    }),
  });
  const oldRoute = request();
  function deliver() {
    captureCalls++;
    handler(oldRoute, endpoint);
    captured = true;
  }
  function mutate() {
    assert.ok(captured, "race mutation must wait for matching handler capture");
    assert.equal(released, false, "old response must stay held during mutation");
    changed = true;
  }
  // The checker synchronizes on the delayed request itself: resolved V2 cards can
  // remain visible while the held request is pending. Decoys must never release the
  // latch; the matching request arrives per `timing` (view: on selecting Users).
  function triggerCapture() {
    handler(request("revenue"), "revenue");
    if (kind === "identity") handler(request(endpoint, "operator-other"), endpoint);
    if (kind === "filter") handler(request(endpoint, "operator-race", 168), endpoint);
    if (timing === "captured") deliver();
    else if (timing === "microtasks")
      void Promise.resolve()
        .then(() => {})
        .then(() => {})
        .then(deliver);
    else if (timing === "ticks") setImmediate(() => setImmediate(deliver));
    else assert.equal(timing, "missing");
  }
  const page = {
    waitForFunction: async () => {
      throw new Error("race checker must synchronize on the delayed request, not a UI predicate");
    },
    getByRole: (role: string, options: { name: string; exact: boolean }) => {
      assert.equal(options.exact, true);
      if (role === "button") {
        // Phone header: the real selectView opens the drawer with this button before choosing a view.
        assert.equal(options.name, "Mở menu quản trị");
        return {
          isVisible: async () => true,
          click: async () => {
            drawerOpened = true;
          },
        };
      }
      if (role === "heading")
        return {
          count: async () => {
            assert.ok(released);
            return options.name === "Khách hàng" ? (defect === "stale" ? 1 : 0) : 1;
          },
        };
      assert.equal(role, "combobox");
      return {
        selectOption: async (value: string) => {
          assert.equal(kind, "filter");
          assert.equal(options.name, "Khoảng thời gian");
          assert.equal(value, "7d");
          mutate();
        },
      };
    },
    evaluate: async (_fn: unknown, value?: string) => {
      if (value) {
        assert.equal(value, "operator-new");
        mutate();
      } else assert.ok(released, "render frames must follow the delayed response");
    },
    locator: (selector: string) => {
      if (selector === ".platform-admin__navigation")
        return {
          waitFor: async () => {},
          getAttribute: async (name: string) => {
            assert.equal(name, "data-open");
            return drawerOpened ? "true" : "false";
          },
        };
      if (selector === '[data-admin-view="users"]')
        return {
          waitFor: async () => assert.ok(drawerOpened, "phone drawer must be opened first"),
          click: async () => {
            assert.equal(kind, "view");
            assert.ok(drawerOpened, "phone drawer must be opened first");
            triggerCapture();
          },
        };
      assert.equal(selector, ".platform-admin__overview .platform-admin__metric-card-value");
      return {
        filter: ({ hasText }: { hasText: RegExp }) => ({
          first: () => ({
            waitFor: async () => {
              assert.ok(hasText.test("303"));
              assert.ok(changed);
            },
          }),
          count: async () => {
            assert.ok(hasText.test("101"));
            assert.ok(released);
            return defect === "stale" ? 1 : 0;
          },
        }),
      };
    },
    close: async () => {
      assert.ok(privacyChecked);
      closed = true;
    },
  };
  const run = runInNewContext(`${checker.slice(start, end)}\n}; raceChecks`, {
    assert,
    URL,
    // The delivered click helper runs for real against the doubled page.
    selectView: runInNewContext(
      `${checker.slice(checker.indexOf("async function selectView("), checker.indexOf("async function navigate("))}; selectView`,
      {},
    ),
    token: (identity: string) => identity,
    check: async (name: string, action: () => Promise<void>) => {
      if (name === `race/${kind}`) await action();
    },
    pageFor: async (_enabled: string, width: number, options: any) => {
      assert.equal(width, 390);
      assert.equal(options.adminToken, "operator-race");
      assert.equal(options.ignoreCancellation, true);
      handler = options.handler;
      if (kind !== "view") triggerCapture();
      return { page };
    },
    settle: async () => {},
    navigate: async (_state: unknown, view: string) => {
      assert.equal(view, "revenue");
      mutate();
    },
    fixtureResponse: (_url: string, scenario: string, value: number) => {
      assert.equal(scenario, "measured");
      return value;
    },
    fulfill: (route: unknown, value: number) => {
      if (route === oldRoute) {
        assert.ok(changed, "delayed old response must follow the new identity/filter/view");
        assert.equal(value, 101);
        released = true;
      } else assert.equal(value, 303, "nonmatching requests must be fulfilled normally");
    },
    privacy: async () => {
      assert.ok(released);
      privacyChecked = true;
    },
    setTimeout: (callback: () => void, ms: number) => {
      assert.ok(
        ms > 0 && ms <= 12000,
        "capture deadline must be bounded by the browser's default timeout",
      );
      // Advance only the missing-request deadline immediately. Successful cases
      // retain a real watchdog, cleared by the delivered checker on capture.
      const timer = setTimeout(callback, timing === "missing" ? 0 : 1000);
      timers.add(timer);
      return timer;
    },
    clearTimeout: (timer: ReturnType<typeof setTimeout>) => {
      clearTimeout(timer);
      timers.delete(timer);
    },
  });
  try {
    await run("https://fixture.invalid");
    assert.equal(captureCalls, 1);
    assert.ok(captured && changed && released && privacyChecked && closed);
  } finally {
    const pendingTimers = timers.size;
    for (const timer of timers) clearTimeout(timer);
    assert.equal(pendingTimers, 0, "capture watchdog must be cleared on success and timeout");
  }
}

for (const kind of ["identity", "filter", "view"]) {
  test(
    `F2 race/${kind} waits for the delivered handler after loading UI`,
    { timeout: 3000 },
    async () => {
      // Run the actual race coordinator, including its predicates, mutations,
      // stale-response assertions and privacy call; only browser I/O is doubled.
      for (const timing of ["captured", "microtasks", "ticks"])
        await exerciseRaceCapture(kind, timing);
      await assert.rejects(exerciseRaceCapture(kind, "ticks", "stale"), { code: "ERR_ASSERTION" });
    },
  );
  test(
    `F2 race/${kind} fails within a bounded deadline if its request never arrives`,
    { timeout: 3000 },
    async () => {
      await assert.rejects(
        exerciseRaceCapture(kind, "missing"),
        new RegExp(
          `race/${kind}.*timed out.*?/api/v1/platform-admin/${kind === "view" ? "users" : "overview"}`,
        ),
      );
    },
  );
}

function navigationKeyboardHarness(phone: boolean, defect = "") {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  );
  const navigation = readFileSync(
    new URL("../src/features/platform-admin/AdminNavigation.tsx", import.meta.url),
    "utf8",
  );
  let activeView = "overview";
  let drawerOpen = false;
  const el = (id: string, label = "") => ({
    id,
    getAttribute: (name: string) => (name === "aria-label" ? label : null),
  });
  const main = el("admin-content");
  const menu = el("menu", "Mở menu quản trị");
  const close = el("close", "Đóng menu quản trị");
  const doc = { activeElement: el("theme-dark") as { id: string } };
  const buttons = { overview: el("overview"), "media-orders": el("media-orders") };
  const frames: (() => void)[] = [];
  const changes: string[] = [];
  const focusedViews: string[] = [];
  const events: string[] = [];
  // Execute the delivered callbacks, including the deferred main-ref focus.
  // Only DOM rendering is doubled; host tests own Chromium.
  const changeSource = dashboard.match(/function changeAdminView\([\s\S]*?\n  \}/)?.[0];
  assert.ok(changeSource);
  const changeView = runInNewContext(`${stripTypeScriptTypes(changeSource)}; changeAdminView`, {
    setActiveView: (view: string) => {
      changes.push(view);
      if (defect !== "view") activeView = view;
    },
    operationalView: () => false,
    rangePreset: "day",
    resetScopedOffsets: () => {},
    window: { requestAnimationFrame: (frame: () => void) => frames.push(frame) },
    adminContentRef: {
      current: {
        focus: () => {
          focusedViews.push(activeView);
          // The drawer closes as part of the view change, then content takes focus.
          drawerOpen = false;
          if (defect !== "focus") doc.activeElement = main;
        },
      },
    },
  });
  const sidebarSource = navigation.match(/onClick=\{(\(\) => onChange\(id\))\}/)?.[1];
  assert.ok(sidebarSource);
  assert.match(navigation, /aria-current=\{active === id \? "page" : undefined\}/);
  assert.match(navigation, /<nav[^>]*aria-label="Khu vực quản trị"/);
  assert.match(navigation, /aria-label="Đóng menu quản trị"/);
  assert.match(dashboard, /aria-label="Mở menu quản trị"/);
  const destinations = [...navigation.matchAll(/^ {2}\["([^"]+)",/gm)].map((match) => match[1]);
  assert.deepEqual(destinations, [
    "overview",
    "revenue",
    "media-orders",
    "plans",
    "users",
    "merchants",
    "customer-care",
    "web-analytics",
    "studio-usage",
    "geography",
    "livestream",
    "ai-quality",
    "live-sessions",
    "tts-endpoint",
    "notifications",
    "credit-costs",
    "cost-tenants",
    "avatars",
    "account",
    "authoring-settings",
    "data-quality",
    "audit-security",
    "audit-rows",
  ]);
  assert.match(navigation, /items\.some\(\(\[included\]\) => included === id\)/);
  assert.match(
    dashboard,
    /<AdminNavigation[\s\S]*?active=\{activeView\}[\s\S]*?onChange=\{changeAdminView\}/,
  );
  assert.match(dashboard, /<main\s+ref=\{adminContentRef\}\s+id="admin-content"\s+tabIndex=\{-1\}/);
  const flushFrames = () => {
    while (frames.length) frames.shift()!();
  };
  const visibleItems = () => !phone || drawerOpen;
  const itemLocator = (view: keyof typeof buttons) => ({
    isVisible: async () => visibleItems(),
    waitFor: async () => assert.ok(visibleItems(), `${view} must become visible`),
    focus: async () => {
      assert.ok(visibleItems(), "hidden items cannot take focus");
      doc.activeElement = buttons[view];
    },
    click: async () => {
      assert.ok(visibleItems(), "click needs a visible item (open the drawer on phones)");
      runInNewContext(`(${sidebarSource})`, { onChange: changeView, id: view })();
      flushFrames();
    },
    evaluate: async (fn: (node: object) => unknown) => fn(buttons[view]),
    getAttribute: async (name: string) => {
      assert.equal(name, "aria-current");
      return activeView === view ? "page" : null;
    },
  });
  const openDrawer = () => {
    drawerOpen = true;
    events.push("open");
    if (defect !== "drawer-focus") doc.activeElement = close;
  };
  const page = {
    locator: (selector: string) => {
      if (selector === '[data-admin-view="overview"]') return itemLocator("overview");
      if (selector === '[data-admin-view="media-orders"]') return itemLocator("media-orders");
      if (selector === ".platform-admin__navigation")
        return {
          waitFor: async () => {},
          getAttribute: async (name: string) => {
            assert.equal(name, "data-open");
            return drawerOpen ? "true" : "false";
          },
        };
      if (selector === '.platform-admin__navigation[role="dialog"]')
        return {
          waitFor: async (options?: { state: string }) =>
            assert.equal(
              drawerOpen,
              options?.state !== "detached",
              "drawer dialog state must match",
            ),
        };
      if (selector === '.platform-admin__navigation [aria-current="page"]')
        return {
          count: async () => 1,
          getAttribute: async (name: string) => {
            assert.equal(name, "data-admin-view");
            return activeView;
          },
        };
      if (selector === ".platform-admin__skip-link")
        return {
          focus: async () => {
            doc.activeElement = el("skip");
          },
        };
      if (selector === "#admin-overview-title" || selector === "#admin-media-orders-title")
        return {
          waitFor: async () =>
            assert.equal(
              activeView,
              selector === "#admin-media-orders-title" ? "media-orders" : "overview",
              "selected view heading must render",
            ),
        };
      if (selector === "#admin-content")
        return { evaluate: async (fn: (node: object) => unknown) => fn(main) };
      return assert.fail(`unexpected navigation locator: ${selector}`);
    },
    getByRole: (role: string, options: { name: string; exact: boolean }) => {
      assert.equal(role, "button");
      assert.equal(options.exact, true);
      assert.ok(
        options.name === "Mở menu quản trị" || options.name === "Đóng menu quản trị",
        `unexpected button: ${options.name}`,
      );
      const target = options.name === "Mở menu quản trị" ? menu : close;
      return {
        isVisible: async () => phone && target === menu,
        focus: async () => {
          doc.activeElement = target;
        },
        click: async () => {
          assert.equal(target, menu);
          openDrawer();
        },
        evaluate: async (fn: (node: object) => unknown) => fn(target),
      };
    },
    keyboard: {
      press: async (key: string) => {
        if (key === "Enter" && doc.activeElement === menu) openDrawer();
        else if (key === "Escape") {
          assert.ok(drawerOpen, "Escape is only expected while the drawer is open");
          drawerOpen = false;
          events.push("escape");
          doc.activeElement = menu;
        } else if (key === "Tab") {
          const order = [buttons.overview, buttons["media-orders"]];
          const index = order.indexOf(doc.activeElement as (typeof order)[number]);
          assert.ok(index >= 0 && index < order.length - 1, "Tab must start on a nav item");
          doc.activeElement = order[index + 1];
        } else if (key === "Enter" && doc.activeElement === buttons["media-orders"])
          void itemLocator("media-orders").click();
        else assert.fail(`unexpected key ${key} on ${doc.activeElement.id}`);
        flushFrames();
      },
    },
    waitForFunction: async (fn: () => boolean) => {
      assert.equal(fn(), true, "view navigation must move focus to #admin-content");
    },
  };
  const slice = (from: string, to: string) =>
    checker.slice(checker.indexOf(from), checker.indexOf(to));
  const keyboardNavigation = runInNewContext(
    `${slice("async function selectView(", "async function accessibleRegions(")}; ${slice("async function keyboardNavigation(", "async function browserContrast(")}; keyboardNavigation`,
    {
      assert,
      document: {
        get activeElement() {
          return doc.activeElement;
        },
      },
      getComputedStyle: () => ({ outlineStyle: "solid" }),
      headingIDs: { overview: "admin-overview-title", "media-orders": "admin-media-orders-title" },
      settle: async () => {},
    },
  );
  return {
    run: () => keyboardNavigation({ page }),
    changes,
    focusedViews,
    events,
  };
}

for (const phone of [false, true])
  test(`M8 ${phone ? "phone drawer" : "sidebar and rail"} keyboard navigation commits the selected view and focuses main content`, async () => {
    const harness = navigationKeyboardHarness(phone);
    await harness.run();
    assert.deepEqual(harness.changes, ["media-orders", "overview"]);
    assert.deepEqual(harness.focusedViews, ["media-orders", "overview"]);
    // Phones open the drawer by keyboard (focus lands on its close button), Escape closes it, then it reopens.
    assert.deepEqual(harness.events, phone ? ["open", "escape", "open", "open"] : []);
  });

test("M8 keyboard navigation rejects missing product focus, an unchanged selected view or a drawer that does not take focus", async () => {
  for (const phone of [false, true]) {
    await assert.rejects(navigationKeyboardHarness(phone, "focus").run(), /must move focus/);
    await assert.rejects(navigationKeyboardHarness(phone, "view").run(), /selected view heading/);
  }
  await assert.rejects(
    navigationKeyboardHarness(true, "drawer-focus").run(),
    /drawer open moves focus to its close button/,
  );
});

test("M8 the old compact select is not a driven control: harness reads the visible nav item and its aria-current", () => {
  const checker = readFileSync(
    new URL("../tools/visual-check-platform-admin.cjs", import.meta.url),
    "utf8",
  );
  assert.ok(!/getByRole\("combobox", \{ name: "Khu vực quản trị"/.test(checker));
  assert.ok(!/navigation-compact select"\)\s*\.inputValue/.test(checker));
  assert.match(checker, /data-admin-view/);
  assert.match(checker, /Mở menu quản trị/);
});

test("M8 synthetic route fixtures satisfy the real delivered contracts for every scenario", () => {
  const supportCase = "support-cases/71000000-0000-4000-8000-000000000001";
  const parsers: Record<string, (value: unknown) => unknown> = {
    dashboard: contracts.parseDashboard,
    overview: contracts.parseAdminOverview,
    revenue: contracts.parseAdminRevenue,
    "revenue/orders": contracts.parseAdminRevenueOrders,
    plans: parsePlanList,
    "audit/rows": parseAuditRows,
    "revenue/plans": parseRevenuePlans,
    "media-orders": parseTeamOrderPage,
    "costs/sessions": parseAdminSessionCosts,
    "costs/tenants": parseAdminTenantCosts,
    users: contracts.parseAdminUsers,
    merchants: contracts.parseAdminMerchants,
    "feedback/summary": contracts.parseFeedbackSummary,
    feedback: contracts.parseFeedbackPage,
    "survey-contacts": contracts.parseSurveyContacts,
    "analytics/web": contracts.parseWebAnalytics,
    "analytics/studio": contracts.parseStudioAnalytics,
    "analytics/realtime": contracts.parseRealtime,
    "analytics/geography": contracts.parseGeography,
    "data-quality": contracts.parseDataQuality,
    "operations/communications": operationsContracts.parseCommunications,
    "audit-security": contracts.parseAuditSecurity,
    avatars: parseAvatarList,
    "live-sessions": parseLiveSessions,
    "tts-endpoint": parseTtsEndpoint,
    "support-cases": supportContracts.parseSupportPage,
    "support-cases/summary": supportContracts.parseSupportSummary,
    [supportCase]: supportContracts.parseSupportCase,
    [`${supportCase}/history`]: supportContracts.parseSupportHistory,
  };
  // Every fixture endpoint must have exactly one explicit parser (no positional drift).
  assert.deepEqual(Object.keys(parsers).sort(), [...endpoints].sort());
  for (const scenario of ["measured", "measured-zero", "unknown", "unsupported", "empty", "stale"])
    endpoints.forEach((endpoint: string) => {
      for (const channel of endpoint === "survey-contacts" ? ["email", "phone"] : ["email"]) {
        const url = `http://127.0.0.1/api/v1/platform-admin/${endpoint}?from=2026-10-01T00:00:00.000Z&to=2026-10-08T00:00:00.000Z&bucket=day&limit=25&offset=0&channel=${channel}&cohort=feedback_followup`;
        assert.doesNotThrow(
          () => parsers[endpoint](fixtureResponse(url, scenario)),
          `${scenario}: ${endpoint}: ${channel}`,
        );
      }
    });
  assert.throws(
    () => fixtureResponse("http://127.0.0.1/api/v1/unapproved"),
    /UNMATCHED_FIXTURE_ROUTE/,
  );
});

test("M8 fixture truth preserves absent denominators, partial evidence and one survey channel", () => {
  const fixture = (endpoint: string, scenario = "measured", channel = "email") =>
    fixtureResponse(
      `http://127.0.0.1/api/v1/platform-admin/${endpoint}?from=2026-10-01T00:00:00.000Z&to=2026-10-08T00:00:00.000Z&bucket=day&channel=${channel}&cohort=feedback_followup`,
      scenario,
    );
  assert.equal(fixture("revenue", "measured-zero").paid_revenue_vnd.value, 0);
  for (const scenario of ["unknown", "unsupported"]) {
    assert.equal(fixture("revenue", scenario).paid_revenue_vnd.availability, scenario);
    assert.equal(fixture("revenue", scenario).paid_revenue_vnd.value, null);
  }
  assert.equal(fixture("analytics/web", "measured-zero").summary.sessions_per_user.value, null);
  assert.equal(fixture("users").items[0].last_activity.value, null);
  assert.equal(
    fixture("data-quality").metric_catalog.find(
      (metric: { id: string }) => metric.id === "livestream_concurrency",
    ).availability,
    "partial",
  );
  assert.equal(fixture("analytics/geography").website.unknown_events, 95);
  for (const channel of ["email", "phone"]) {
    const data = fixture("survey-contacts", "measured", channel);
    const other = channel === "email" ? "phone_masked" : "email_masked";
    assert.equal(data.items[0][other], null);
    assert.throws(
      () =>
        contracts.parseSurveyContacts({
          ...data,
          items: [{ ...data.items[0], [other]: "prohibited" }],
        }),
      /INVALID_RESPONSE/,
    );
  }
});

test("order drawer Escape never closes while the operator types in a text field", () => {
  const view = readFileSync(
    new URL("../src/features/platform-admin/views/MediaOrdersView.tsx", import.meta.url),
    "utf8",
  );
  const handler = view.slice(view.indexOf('event.key !== "Escape"'), view.indexOf("onClose();"));
  assert.match(handler, /TEXTAREA\|INPUT\|SELECT/);
  assert.match(handler, /isContentEditable/);
  assert.ok(handler.indexOf("TEXTAREA") < handler.indexOf("preventDefault"));
});
