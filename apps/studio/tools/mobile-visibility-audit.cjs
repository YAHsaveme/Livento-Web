const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const { createContrastTools } = require("./contrast-composition.cjs");
const focusChecks = require("./mobile-focus-checks.cjs");
const { measureSurfaces } = require("./contrast-pixels.cjs");

const root = path.resolve(__dirname, "../../..");
const studioCwd = path.join(root, "apps/studio");
const siteCwd = path.join(root, "apps/site");
const studioOrigin = "http://127.0.0.1:46230";
// Next refuses a second `next dev` in the same app directory, so when the canonical 4180 dev server
// (already verified to be rooted in this working tree) is running, reuse it explicitly.
const reusedSiteOrigin = process.env.LIVENTO_AUDIT_SITE_ORIGIN || "";
const siteOrigin = reusedSiteOrigin || "http://127.0.0.1:46231";
const output = path.join(
  root,
  `output/playwright/mobile-visibility${process.env.LIVENTO_REDUCED_MOTION ? "-reduce" : ""}`,
);
const browserPath =
  process.env.LIVENTO_BROWSER_PATH ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ].find((candidate) => fs.existsSync(candidate));

function start(command, args, cwd, env = {}) {
  const child = spawn(command, args, {
    cwd,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, ...env },
  });
  let log = "";
  child.stdout.on("data", (chunk) => (log += chunk));
  child.stderr.on("data", (chunk) => (log += chunk));
  child.readLog = () => log;
  return child;
}

async function waitFor(origin, child) {
  for (let i = 0; i < 900; i++) {
    if (child.exitCode !== null) throw new Error(child.readLog());
    try {
      const response = await fetch(origin);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Server did not become ready: ${origin}\n${child.readLog()}`);
}

async function ensureHomepageMedia(page, width) {
  const assetFigures = page.locator(".cinematic-home .livento-visual");
  const count = await assetFigures.count();
  assert.ok(count >= 12, `${width}px: expected full Homepage visual set, found ${count}`);
  let visibleAssets = 0;
  for (let index = 0; index < count; index++) {
    const figure = assetFigures.nth(index);
    if (!(await figure.isVisible())) continue;
    visibleAssets += 1;
    await figure.evaluate((element) =>
      element.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }),
    );
    const image = figure.locator(".livento-visual__image");
    await image.waitFor({ state: "visible" });
    await page.waitForFunction(
      (element) =>
        element instanceof HTMLImageElement &&
        element.complete &&
        element.naturalWidth > 0 &&
        element.naturalHeight > 0,
      await image.elementHandle(),
      { timeout: 10000 },
    );
  }
  assert.ok(visibleAssets >= 12, `${width}px: too few visible Homepage assets (${visibleAssets})`);

  const posters = page.locator(".cinematic-home .cinematic-media__poster");
  for (let index = 0; index < (await posters.count()); index++) {
    const poster = posters.nth(index);
    await poster.evaluate((element) =>
      element.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }),
    );
    await page.waitForFunction(
      (element) =>
        element instanceof HTMLImageElement &&
        element.complete &&
        element.naturalWidth > 0 &&
        element.naturalHeight > 0,
      await poster.elementHandle(),
      { timeout: 10000 },
    );
  }
  await page
    .locator(".cinematic-hero")
    .evaluate((element) =>
      element.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" }),
    );
  await page.waitForTimeout(900);
}

// Text over gradients/images/pseudo layers/backdrops is measured from rendered pixels. Failures are
// asserted (set LIVENTO_SURFACE_REPORT_ONLY=1 to only record); unmeasurable surfaces are always
// recorded with their reasons, never silently passed.
async function surfaceAudit(page, label) {
  const result = await measureSurfaces(page, label);
  fs.appendFileSync(path.join(output, "surface-contrast.jsonl"), JSON.stringify(result) + "\n");
  if (!process.env.LIVENTO_SURFACE_REPORT_ONLY)
    assert.deepEqual(
      result.failures,
      [],
      label + ": rendered-pixel contrast " + JSON.stringify(result.failures.slice(0, 12)),
    );
  return result;
}

async function scan(page, label) {
  await page.waitForTimeout(300);
  await page.evaluate(`window.__contrast = (${createContrastTools.toString()})();`);
  const result = await page.evaluate((auditLabel) => {
    const parse = (value) => {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1]
        .split(/[, /]+/)
        .filter(Boolean)
        .map(Number);
      if (parts.length < 3 || parts.some((part, index) => index < 3 && !Number.isFinite(part)))
        return null;
      return { r: parts[0], g: parts[1], b: parts[2], a: Number.isFinite(parts[3]) ? parts[3] : 1 };
    };
    const lum = ({ r, g, b }) => {
      const channel = (n) => {
        const x = n / 255;
        return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const ratio = (a, b) => {
      const l1 = lum(a);
      const l2 = lum(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const visible = (element) => {
      for (let current = element; current; current = current.parentElement) {
        if (current instanceof HTMLDetailsElement && !current.open) {
          const summary = current.querySelector(":scope > summary");
          if (element !== summary && !summary?.contains(element)) return false;
        }
        if (current.hidden || current.getAttribute("aria-hidden") === "true") return false;
      }
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return (
        element.checkVisibility() &&
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        rect.width > 0 &&
        rect.height > 0
      );
    };
    const background = (element) => {
      const paint = window.__contrast.paint(element);
      return { color: paint.paper, visualBackdrop: paint.manual.length > 0, paint };
    };
    const manualReview = [];
    const severeContrast = [];
    let deterministicTextCount = 0;
    const invisiblePaint = [];
    const clippedControls = [];
    const controls = [
      ...document.querySelectorAll(
        'button,a[href],summary,input,select,textarea,[role="button"],[role="tab"]',
      ),
    ].filter(visible);
    for (const element of controls) {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      const label = (element.getAttribute("aria-label") || element.textContent || element.tagName)
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 100);
      if (rect.left < -1 || rect.right > innerWidth + 1) {
        // Off-screen is only acceptable inside an explicit horizontal scroller that is itself
        // contained by the viewport (the control is then reachable by scrolling it).
        let scroller = null;
        for (let node = element.parentElement; node && !scroller; node = node.parentElement) {
          const overflowX = getComputedStyle(node).overflowX;
          if (
            (overflowX === "auto" || overflowX === "scroll") &&
            node.scrollWidth > node.clientWidth
          )
            scroller = node;
        }
        const box = scroller?.getBoundingClientRect();
        const contained = Boolean(box) && box.left >= -1 && box.right <= innerWidth + 1;
        if (!contained) clippedControls.push({ label, left: rect.left, right: rect.right });
      }
      if (Number(style.opacity || 1) < 0.32 && !element.matches(':disabled,[aria-disabled="true"]'))
        invisiblePaint.push({ label, reason: "opacity", opacity: style.opacity });
      const fg = parse(style.color);
      const bg = background(element);
      if (fg && !bg.visualBackdrop && !element.matches(':disabled,[aria-disabled="true"]')) {
        const contrast = bg.paint.contrast;
        const minimum = element.matches(':disabled,[aria-disabled="true"]') ? 1.8 : 3;
        if (contrast < minimum)
          severeContrast.push({
            label,
            contrast: Number(contrast.toFixed(2)),
            color: style.color,
            background: `rgb(${bg.color.r}, ${bg.color.g}, ${bg.color.b})`,
            kind: "control",
          });
      }
    }
    const textElements = [
      ...document.querySelectorAll(
        "h1,h2,h3,h4,h5,h6,p,li,dt,dd,label,small,strong,span,button,a,summary",
      ),
    ].filter((element) => {
      if (!visible(element) || !element.textContent?.trim()) return false;
      return ![...element.children].some((child) => visible(child) && child.textContent?.trim());
    });
    for (const element of textElements) {
      const style = getComputedStyle(element);
      const fg = parse(style.color);
      const bg = background(element);
      if (bg.visualBackdrop)
        manualReview.push({
          label: element.textContent.trim().slice(0, 100),
          reasons: bg.paint.manual,
        });
      if (!fg || bg.visualBackdrop) continue;
      const contrast = bg.paint.contrast;
      const fontSize = Number.parseFloat(style.fontSize) || 16;
      const weight = Number.parseInt(style.fontWeight, 10) || 400;
      const largeText = fontSize >= 24 || (fontSize >= 18.66 && weight >= 700);
      const disabled =
        element.matches(':disabled,[aria-disabled="true"]') ||
        Boolean(element.closest(':disabled,[aria-disabled="true"]'));
      if (disabled) continue;
      deterministicTextCount++;
      const minimum = largeText ? 3 : 4.5;
      if (contrast < minimum)
        severeContrast.push({
          label: element.textContent.trim().replace(/\s+/g, " ").slice(0, 100),
          contrast: Number(contrast.toFixed(2)),
          minimum,
          color: style.color,
          background: `rgb(${bg.color.r}, ${bg.color.g}, ${bg.color.b})`,
          kind: "text",
        });
    }
    return {
      auditLabel,
      deterministicTextCount,
      manualReview,
      severeContrast,
      invisiblePaint,
      clippedControls,
      scrollWidth: document.documentElement.scrollWidth,
      viewport: innerWidth,
    };
  }, label);
  fs.appendFileSync(path.join(output, "contrast-inventory.jsonl"), JSON.stringify(result) + "\n");
  return result;
}

// Primary module rail vs the Advanced control: every tab must be reachable and must win the hit
// test at its centre (never the Advanced summary), and the rail may not extend under it.
async function assertPrimaryNavHitTesting(page, width) {
  const geometry = await page.evaluate(() => {
    const rail = document.querySelector(".module-nav");
    const advanced = document.querySelector(".advanced-nav > summary");
    const style = getComputedStyle(rail);
    const r = rail.getBoundingClientRect();
    const a = advanced.getBoundingClientRect();
    return {
      railRight: r.right,
      advancedLeft: a.left,
      separateRows: r.top >= a.bottom || r.bottom <= a.top,
      overflowX: style.overflowX,
      scrollable: rail.scrollWidth > rail.clientWidth,
      tabs: rail.querySelectorAll(".nav-item").length,
    };
  });
  assert.equal(geometry.tabs, 5, `${width}px: expected 5 primary tabs, found ${geometry.tabs}`);
  assert.ok(
    geometry.separateRows || geometry.railRight <= geometry.advancedLeft + 0.5,
    `${width}px: module rail overlaps Advanced control ${JSON.stringify(geometry)}`,
  );
  if (geometry.scrollable)
    assert.ok(
      ["auto", "scroll"].includes(geometry.overflowX),
      `${width}px: rail overflows but overflow-x is ${geometry.overflowX}`,
    );
  // Keep the navigation contract's canonical label list stable across formatting.
  // prettier-ignore
  const primaryLabels = ['Studio', 'Người dẫn AI', 'Sản phẩm', 'Kết quả', 'Cài đặt'];
  for (const name of primaryLabels) {
    const tab = page.locator(".module-nav").getByRole("button", { name, exact: true });
    const result = await tab.evaluate((element) => {
      element.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "instant" });
      const rail = element.closest(".module-nav").getBoundingClientRect();
      const rect = element.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return {
        hit: hit?.outerHTML?.slice(0, 120),
        owned: element === hit || element.contains(hit),
        insideRail: rect.left >= rail.left - 1 && rect.right <= rail.right + 1,
        insideViewport: rect.left >= -1 && rect.right <= innerWidth + 1,
        size: [Math.round(rect.width), Math.round(rect.height)],
        visibleLabel: [...element.querySelectorAll("span")].some(
          (label) =>
            label.getBoundingClientRect().width > 0 && getComputedStyle(label).display !== "none",
        ),
      };
    });
    assert.ok(result.owned, `${width}px: "${name}" tab is covered by ${result.hit}`);
    assert.ok(result.visibleLabel, `${width}px: "${name}" needs a visible navigation label`);
    assert.ok(
      result.insideRail && result.insideViewport,
      `${width}px: "${name}" tab not fully inside rail/viewport ${JSON.stringify(result)}`,
    );
    assert.ok(
      result.size[0] >= 44 && result.size[1] >= 44,
      `${width}px: "${name}" tab touch target ${result.size}`,
    );
    await tab.click({ timeout: 3000 });
  }
}

// Every action in an opened details menu must be fully inside the viewport and win its hit test.
async function assertOpenMenuHitTesting(page, menuSelector, label, width) {
  const failures = await page.evaluate((selector) => {
    const menu = document.querySelector(selector);
    const items = [...menu.querySelectorAll("button, a[href], summary")].filter((element) => {
      const box = element.getBoundingClientRect();
      return (
        element.checkVisibility() &&
        box.width > 0 &&
        box.height > 0 &&
        getComputedStyle(element).visibility !== "hidden"
      );
    });
    const problems = [];
    const container = [...menu.querySelectorAll(":scope > div")][0] || menu;
    const containerBox = container.getBoundingClientRect();
    if (containerBox.left < 0 || containerBox.right > innerWidth)
      problems.push(
        `menu panel outside viewport (${Math.round(containerBox.left)}..${Math.round(containerBox.right)})`,
      );
    for (const element of items) {
      element.scrollIntoView({ block: "nearest", behavior: "instant" });
      const rect = element.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      const name = (element.getAttribute("aria-label") || element.textContent || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 60);
      if (rect.left < -1 || rect.right > innerWidth + 1)
        problems.push(
          `${name}: outside viewport (${Math.round(rect.left)}..${Math.round(rect.right)})`,
        );
      if (!(element === hit || element.contains(hit)))
        problems.push(`${name}: covered by ${hit?.outerHTML?.slice(0, 80)}`);
      if (innerWidth < 700 && rect.height < 44)
        problems.push(`${name}: height ${Math.round(rect.height)} < 44`);
    }
    return { count: items.length, problems };
  }, menuSelector);
  assert.ok(failures.count > 0, `${width}px ${label}: menu has no actions`);
  assert.deepEqual(
    failures.problems,
    [],
    `${width}px ${label}: ${JSON.stringify(failures.problems)}`,
  );
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  for (const file of ["contrast-inventory.jsonl", "surface-contrast.jsonl"])
    fs.rmSync(path.join(output, file), { force: true });
  const site = reusedSiteOrigin
    ? null
    : start(
        process.execPath,
        [
          path.join(siteCwd, "node_modules/next/dist/bin/next"),
          "dev",
          ...(process.env.LIVENTO_AUDIT_WEBPACK ? ["--webpack"] : []),
          "--hostname",
          "127.0.0.1",
          "--port",
          "46231",
        ],
        siteCwd,
      );
  const studio = start(
    process.execPath,
    [
      path.join(studioCwd, "node_modules/vite/bin/vite.js"),
      "--host",
      "127.0.0.1",
      "--port",
      "46230",
      "--strictPort",
    ],
    studioCwd,
    {
      VITE_LIVENTO_ENABLE_DEMO_DATA: "true",
      VITE_LIVENTO_ENABLE_DEMO_AUTH: "true",
      VITE_LIVENTO_SITE_ORIGIN: siteOrigin,
    },
  );
  let browser;
  try {
    await Promise.all([
      site
        ? waitFor(siteOrigin, site)
        : fetch(siteOrigin).then((r) => assert.ok(r.ok, "reused site origin must answer 200")),
      waitFor(studioOrigin, studio),
    ]);
    browser = await chromium.launch({ headless: true, executablePath: browserPath });
    const results = [];
    for (const width of [
      320,
      360,
      390,
      430,
      ...(process.env.LIVENTO_REDUCED_MOTION ? [1280] : []),
    ]) {
      const page = await browser.newPage({
        viewport: { width, height: { 320: 568, 360: 640, 390: 667, 430: 740 }[width] || 900 },
        isMobile: width < 700,
        hasTouch: width < 700,
        reducedMotion: process.env.LIVENTO_REDUCED_MOTION ? "reduce" : "no-preference",
      });
      const pageErrors = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));

      await page.goto(`${studioOrigin}/studio?module=live-studio`, {
        waitUntil: "domcontentloaded",
      });
      await page.locator(".topbar").waitFor({ state: "visible" });
      await page.locator(".guided-studio").waitFor();
      assert.deepEqual(
        await page.evaluate(() => ({
          width: innerWidth,
          height: innerHeight,
          scale: visualViewport.scale,
        })),
        { width, height: { 320: 568, 360: 640, 390: 667, 430: 740 }[width] || 900, scale: 1 },
        "exact CSS viewport and zoom",
      );
      assert.equal(
        await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches),
        Boolean(process.env.LIVENTO_REDUCED_MOTION),
      );
      let report = await scan(page, `studio-${width}`);
      await surfaceAudit(page, `studio-${width}`);
      assert.equal(report.scrollWidth <= report.viewport + 1, true, JSON.stringify(report));
      assert.deepEqual(report.clippedControls, [], JSON.stringify(report));
      assert.deepEqual(report.invisiblePaint, [], JSON.stringify(report));
      assert.deepEqual(report.severeContrast, [], JSON.stringify(report));

      if (width < 700) await assertPrimaryNavHitTesting(page, width);
      const navigationGeometry = await page.locator(".module-nav .nav-item").evaluateAll((items) =>
        items.map((element) => {
          const rect = element.getBoundingClientRect();
          const hit = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          );
          return {
            label: element.textContent,
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            hit: element === hit || element.contains(hit),
          };
        }),
      );
      const positions = await page.evaluate(() => ({
        sidebar: getComputedStyle(document.querySelector(".sidebar")).position,
        topbar: getComputedStyle(document.querySelector(".topbar")).position,
        top: getComputedStyle(document.querySelector(".topbar")).top,
      }));
      if (width < 700)
        assert.deepEqual(positions, { sidebar: "relative", topbar: "relative", top: "0px" });

      const topbarMenu = page.locator(".mobile-topbar-actions > summary");
      if (await topbarMenu.isVisible()) {
        await topbarMenu.click();
        report = await scan(page, `studio-topbar-menu-${width}`);
        assert.deepEqual(report.clippedControls, [], JSON.stringify(report));
        assert.deepEqual(report.invisiblePaint, [], JSON.stringify(report));
        assert.deepEqual(report.severeContrast, [], JSON.stringify(report));
        // prettier-ignore
        await assertOpenMenuHitTesting(page, '.mobile-topbar-actions', "TopBar Thêm thao tác", width);
        await page.locator(".mobile-topbar-actions button").first().focus();
        await page.keyboard.press("Escape");
        assert.equal(
          await page.locator(".mobile-topbar-actions").evaluate((element) => element.open),
          false,
        );
        assert.equal(
          await topbarMenu.evaluate((element) => element === document.activeElement),
          true,
        );
      }

      const advancedMenu = page.locator(".advanced-nav > summary");
      if (await advancedMenu.isVisible()) {
        await advancedMenu.click();
        report = await scan(page, `studio-advanced-menu-${width}`);
        assert.deepEqual(report.clippedControls, [], JSON.stringify(report));
        assert.deepEqual(report.invisiblePaint, [], JSON.stringify(report));
        assert.deepEqual(report.severeContrast, [], JSON.stringify(report));
        // prettier-ignore
        await assertOpenMenuHitTesting(page, '.advanced-nav > div', "Quản lý nâng cao", width);
        const operationalMenu = page.locator(".advanced-nav-group > summary");
        if (await operationalMenu.isVisible()) {
          await operationalMenu.click();
          await assertOpenMenuHitTesting(page, ".advanced-nav > div", "Công cụ vận hành", width);
          await page.locator(".advanced-nav-group button").first().focus();
          await page.keyboard.press("Escape");
          assert.equal(
            await page.locator(".advanced-nav-group").evaluate((element) => element.open),
            false,
          );
          assert.equal(
            await operationalMenu.evaluate((element) => element === document.activeElement),
            true,
          );
        }
        await page.locator(".advanced-nav > div button").first().focus();
        await page.keyboard.press("Escape");
        assert.equal(
          await page.locator(".advanced-nav").evaluate((element) => element.open),
          false,
        );
        assert.equal(
          await advancedMenu.evaluate((element) => element === document.activeElement),
          true,
        );
      }

      for (const moduleLabel of ["Người dẫn AI", "Sản phẩm", "Kết quả", "Cài đặt", "Studio"]) {
        const moduleButton = page.getByRole("button", { name: moduleLabel, exact: true }).first();
        await moduleButton.click();
        await page.waitForTimeout(80);
        report = await scan(page, `studio-${moduleLabel}-${width}`);
        await surfaceAudit(page, `studio-${moduleLabel}-${width}`);
        assert.equal(report.scrollWidth <= report.viewport + 1, true, JSON.stringify(report));
        assert.deepEqual(report.clippedControls, [], JSON.stringify(report));
        assert.deepEqual(report.invisiblePaint, [], JSON.stringify(report));
        assert.deepEqual(report.severeContrast, [], JSON.stringify(report));
      }
      const keyboardEvidence = await focusChecks.keyboard(page, width);
      await page.addScriptTag({ path: path.join(siteCwd, "node_modules/axe-core/axe.min.js") });
      const axe = await page.evaluate(async () => {
        const r = await axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
        });
        return { violations: r.violations, incomplete: r.incomplete };
      });
      fs.writeFileSync(path.join(output, `axe-${width}.json`), JSON.stringify(axe, null, 2));
      assert.deepEqual(axe.violations, [], "axe WCAG violations");
      const formEvidence = await focusChecks.studioForms(page, width);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        true,
        "no overflow after focused forms",
      );
      assert.equal(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth + 1),
        true,
        "no body paint overflow after focused forms",
      );
      if (process.env.LIVENTO_REDUCED_MOTION) {
        // The preference flag alone proves nothing: assert what actually moves in Studio.
        await page.waitForTimeout(400);
        const studioMotion = await page.evaluate(() => {
          const seconds = (value) =>
            value
              .split(",")
              .map((part) =>
                part.trim().endsWith("ms") ? parseFloat(part) / 1000 : parseFloat(part) || 0,
              );
          const describe = (element) =>
            `${element?.tagName?.toLowerCase()}.${String(element?.className || "")
              .toString()
              .slice(0, 50)}`;
          const running = document
            .getAnimations()
            .filter(
              (a) => a.playState === "running" && (a.effect?.getComputedTiming().duration ?? 0) > 1,
            )
            .map(
              (a) =>
                `${a.animationName || a.transitionProperty || "web-animation"} on ${describe(a.effect?.target)}`,
            );
          const slow = [
            ...document.querySelectorAll(
              'button,a[href],summary,.nav-item,input,textarea,select,dialog,[role="dialog"],.assistant-panel,.assistant-launcher',
            ),
          ]
            .map((element) => ({ element, style: getComputedStyle(element) }))
            .filter(
              ({ style }) =>
                (Math.max(
                  0,
                  ...seconds(style.transitionDuration),
                  ...seconds(style.animationDuration),
                ) > 0.05 &&
                  style.animationName !== "none") ||
                Math.max(0, ...seconds(style.transitionDuration)) > 0.05,
            )
            .map(
              ({ element, style }) =>
                `${describe(element)} transition=${style.transitionDuration} animation=${style.animationName}/${style.animationDuration}`,
            );
          return { running, slow: slow.slice(0, 20) };
        });
        assert.deepEqual(
          studioMotion,
          { running: [], slow: [] },
          `${width}px: Studio reduced-motion contract ${JSON.stringify(studioMotion)}`,
        );
      }
      fs.writeFileSync(
        path.join(output, `overflow-${width}.json`),
        JSON.stringify(
          await page.evaluate(() => ({
            innerWidth,
            rootWidth: document.documentElement.scrollWidth,
            bodyWidth: document.body.scrollWidth,
            outside: [...document.querySelectorAll("*")]
              .map((e) => ({
                tag: e.tagName,
                cls: e.className,
                rect: e.getBoundingClientRect().toJSON(),
                visibility: getComputedStyle(e).visibility,
                display: getComputedStyle(e).display,
              }))
              .filter((e) => e.rect.right > innerWidth + 1 && e.rect.width > 0),
          })),
          null,
          2,
        ),
      );
      await page.screenshot({ path: path.join(output, `studio-viewport-${width}.png`) });
      await page.screenshot({ path: path.join(output, `studio-${width}.png`), fullPage: true });
      assert.equal(
        (await require("sharp")(path.join(output, `studio-${width}.png`)).metadata()).width,
        width,
        "full-page screenshot must keep the exact phone width",
      );

      const brand = page.getByRole("link", { name: "Trang chủ LIVENTO", exact: true });
      assert.equal(
        new URL(await brand.getAttribute("href")).origin,
        siteOrigin,
        `${width}px: Studio logo points to old Vite origin`,
      );
      await brand.click();
      await page.waitForURL(`${siteOrigin}/`);
      await page.locator(".cinematic-home").waitFor({ state: "visible" });
      assert.ok(
        (await page.locator(".cinematic-home img").count()) >= 6,
        `${width}px: new Homepage images missing`,
      );
      assert.ok(
        (await page.locator(".cinematic-home [data-media-id]").count()) >= 2,
        `${width}px: cinematic media contract missing`,
      );
      assert.ok(
        (await page.locator(".cinematic-home .cinematic-media__poster").count()) >= 2,
        `${width}px: cinematic poster fallback missing`,
      );
      await ensureHomepageMedia(page, width);
      if (process.env.LIVENTO_REDUCED_MOTION) {
        const motion = await page.evaluate(() => ({
          animations: document
            .getAnimations()
            .filter((a) => a.playState === "running" && a.effect?.getComputedTiming().duration > 1)
            .map((a) => a.animationName || "web-animation"),
          videos: [...document.querySelectorAll(".cinematic-home video")].filter((v) => !v.paused)
            .length,
        }));
        assert.deepEqual(
          motion,
          { animations: [], videos: 0 },
          `reduced motion contract ${JSON.stringify(motion)}`,
        );
      }
      for (const [name, selector] of [
        ["hero", ".cinematic-hero"],
        ["pricing", ".cinematic-pricing"],
      ]) {
        const section = page.locator(selector).first();
        if (await section.count()) {
          await section.evaluate((e) => e.scrollIntoView({ behavior: "instant", block: "start" }));
          await page.waitForTimeout(800);
          await page.screenshot({ path: path.join(output, `${name}-${width}.png`) });
        }
      }
      const pricingAction = page.locator(".cinematic-pricing a, .cinematic-pricing button").last();
      if (await pricingAction.count()) {
        await pricingAction.evaluate((e) =>
          e.scrollIntoView({ behavior: "instant", block: "center" }),
        );
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(output, `pricing-cta-${width}.png`) });
      }
      report = await scan(page, `homepage-${width}`);
      await surfaceAudit(page, `homepage-${width}`);
      assert.equal(report.scrollWidth <= report.viewport + 1, true, JSON.stringify(report));
      assert.deepEqual(report.clippedControls, [], JSON.stringify(report));
      assert.deepEqual(report.invisiblePaint, [], JSON.stringify(report));
      assert.deepEqual(report.severeContrast, [], JSON.stringify(report));
      await page.screenshot({ path: path.join(output, `homepage-${width}.png`), fullPage: true });

      // Range rectangles measure text layout, not raster ink. Check only actual
      // text nodes so nested element boxes cannot produce spurious failures.
      await page.evaluate(() => document.fonts.ready);
      const commerceInk = await page.locator("#commerce-title").evaluate((heading) => {
        const box = heading.getBoundingClientRect();
        const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        const lines = [];
        while (walker.nextNode()) {
          if (!walker.currentNode.textContent.trim()) continue;
          range.selectNodeContents(walker.currentNode);
          for (const line of range.getClientRects()) {
            if (!line.width || !line.height) continue;
            lines.push({
              top: line.top - box.top,
              bottom: box.bottom - line.bottom,
              left: line.left - box.left,
              right: box.right - line.right,
            });
          }
        }
        return lines;
      });
      assert.ok(commerceInk.length > 0, "Commerce heading must render text");
      assert.ok(
        commerceInk.every((line) => Object.values(line).every((inset) => inset >= -0.5)),
        width + "px: Commerce heading text rect escapes its box: " + JSON.stringify(commerceInk),
      );

      const menu = page.getByRole("button", { name: "Mở menu", exact: true });
      if (await menu.isVisible()) {
        await menu.click();
        const menuGeometry = await page.evaluate(() => {
          const heading = document.querySelector("#commerce-title").getBoundingClientRect();
          const nav = document
            .querySelector(".site-nav.is-open, .mobile-navigation nav")
            .getBoundingClientRect();
          const header = document.querySelector(".site-header");
          return {
            headingTop: heading.top,
            headingLabel: document
              .querySelector("#commerce-title")
              .textContent.trim()
              .replace(/\s+/g, " ")
              .slice(0, 80),
            menuBottom: nav.bottom,
            headerPosition: getComputedStyle(header).position,
          };
        });
        assert.equal(
          menuGeometry.headerPosition,
          "relative",
          `${width}px: ${JSON.stringify(menuGeometry)}`,
        );
        assert.ok(
          menuGeometry.menuBottom <= menuGeometry.headingTop,
          `${width}px: open navigation overlaps Commerce text: ${JSON.stringify(menuGeometry)}`,
        );
        report = await scan(page, `homepage-menu-${width}`);
        const menuSurfaces = await surfaceAudit(page, `homepage-menu-${width}`);
        assert.deepEqual(
          menuSurfaces.unmeasured.filter((surface) => surface.label === menuGeometry.headingLabel),
          [],
          `${width}px: Commerce heading must remain measurable with navigation open`,
        );
        assert.deepEqual(report.clippedControls, [], JSON.stringify(report));
        assert.deepEqual(report.invisiblePaint, [], JSON.stringify(report));
        assert.deepEqual(report.severeContrast, [], JSON.stringify(report));
      }
      assert.deepEqual(pageErrors, [], `${width}px page errors: ${JSON.stringify(pageErrors)}`);
      const authEvidence = await focusChecks.authForms(page, studioOrigin, width);
      results.push({
        width,
        reducedMotion: process.env.LIVENTO_REDUCED_MOTION || false,
        ok: true,
        navigationGeometry,
        positions,
        keyboardEvidence,
        formEvidence,
        authEvidence,
      });
      await page.close();
    }
    fs.writeFileSync(path.join(output, "results.json"), JSON.stringify(results, null, 2));
    console.log("PASS mobile visibility + Studio logo -> new Homepage: 320/360/390/430");
  } finally {
    await browser?.close();
    studio.kill();
    site?.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
