// Real-browser regression for the Site public surfaces that no other gate measured:
//  - /tro-giup readability (light AND dark OS scheme, 320..1280) - the help surface must own its colours
//  - /studio launcher header (Home / Email / Hotline fully inside the viewport, >= 44px)
//  - the CLOSED assistant never covers meaningful content at first paint (mobile first)
// Reuses the canonical Site server when LIVENTO_SITE_TEST_ORIGIN is set (Next refuses a second
// `next dev` in this app directory); otherwise it starts its own on 127.0.0.1:4195.
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const require = createRequire(import.meta.url);
const cwd = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(cwd, "../..");
const { createContrastTools } = require(
  path.join(root, "apps/studio/tools/contrast-composition.cjs"),
);
const { assertClosedAssistantClear, closedAssistantProbe } = require(
  path.join(root, "apps/studio/tools/assistant-clearance.cjs"),
);

const reusedOrigin = process.env.LIVENTO_SITE_TEST_ORIGIN || "";
const origin = reusedOrigin || "http://127.0.0.1:4195";
const output = path.join(root, "output/playwright/site-public-surfaces");
const server = reusedOrigin
  ? null
  : spawn(
      process.execPath,
      ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "4195"],
      { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
    );
let log = "";
server?.stdout.on("data", (chunk) => (log += chunk));
server?.stderr.on("data", (chunk) => (log += chunk));

const WIDTHS = [320, 360, 390, 430, 1280];
const HEIGHT = { 320: 568, 360: 640, 390: 667, 430: 740, 1280: 900 };

// Every visible leaf text node must reach WCAG AA against its REAL composed background.
async function textContrast(page) {
  await page.addScriptTag({
    content: `window.__contrast = (${createContrastTools.toString()})();`,
  });
  return page.evaluate(() => {
    const visible = (element) => {
      for (let node = element; node; node = node.parentElement) {
        if (node instanceof HTMLDetailsElement && !node.open) {
          const summary = node.querySelector(":scope > summary");
          if (element !== summary && !summary?.contains(element)) return false;
        }
        if (node.hidden || node.getAttribute("aria-hidden") === "true") return false;
      }
      const rect = element.getBoundingClientRect();
      return element.checkVisibility() && rect.width > 0 && rect.height > 0;
    };
    const failures = [];
    const unmeasured = [];
    let measured = 0;
    const scope = document.querySelector("main") ?? document.body;
    for (const element of scope.querySelectorAll(
      "h1,h2,h3,p,li,label,small,strong,span,button,a,summary,input",
    )) {
      if (!visible(element)) continue;
      if (element.tagName !== "INPUT" && !element.textContent?.trim()) continue;
      if (
        element.tagName !== "INPUT" &&
        [...element.children].some((child) => visible(child) && child.textContent?.trim())
      )
        continue;
      const paint = window.__contrast.paint(element);
      const label = (element.textContent || element.getAttribute("placeholder") || element.tagName)
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 70);
      if (paint.manual.length) {
        unmeasured.push({ label, reasons: paint.manual });
        continue;
      }
      measured++;
      const style = getComputedStyle(element);
      const size = Number.parseFloat(style.fontSize) || 16;
      const weight = Number.parseInt(style.fontWeight, 10) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const minimum = large ? 3 : 4.5;
      if (paint.contrast < minimum)
        failures.push({
          label,
          contrast: Number(paint.contrast.toFixed(2)),
          minimum,
          color: style.color,
        });
      if (element.tagName === "INPUT") {
        // Placeholder text must stay readable on the field as well.
        const placeholder = getComputedStyle(element, "::placeholder").color;
        const parse = window.__contrast.parse;
        const front = parse(placeholder);
        if (front) {
          const ratio = window.__contrast.ratio(
            window.__contrast.over(front, paint.paper),
            paint.paper,
          );
          if (ratio < 4.5)
            failures.push({
              label: label + " (placeholder)",
              contrast: Number(ratio.toFixed(2)),
              minimum: 4.5,
              color: placeholder,
            });
        }
      }
    }
    return { measured, failures, unmeasured };
  });
}

try {
  for (let i = 0; i < 240; i++) {
    if (server && server.exitCode !== null) throw new Error(log);
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  const browserPath =
    process.env.LIVENTO_BROWSER_PATH ||
    [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
      "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    ].find((candidate) => existsSync(candidate));
  const browser = await chromium.launch({ headless: true, executablePath: browserPath });
  mkdirSync(output, { recursive: true });
  try {
    // ---- Finding 1: Site help readability in both colour schemes --------------------------------
    for (const colorScheme of ["light", "dark"]) {
      for (const width of WIDTHS) {
        const context = await browser.newContext({
          viewport: { width, height: HEIGHT[width] },
          colorScheme,
          isMobile: width < 700,
          hasTouch: width < 700,
        });
        const page = await context.newPage();
        await page.route("**/api/v1/auth/refresh", (route) =>
          route.fulfill({ status: 401, json: { success: false, data: null } }),
        );
        await page.goto(origin + "/tro-giup", { waitUntil: "load" });
        await page.locator(".help-center h1").waitFor({ state: "visible" });
        const label = `help ${colorScheme} ${width}px`;
        const report = await textContrast(page);
        assert.ok(report.measured >= 20, `${label}: only ${report.measured} text nodes measured`);
        assert.deepEqual(
          report.failures,
          [],
          `${label}: contrast ${JSON.stringify(report.failures.slice(0, 8))}`,
        );
        assert.deepEqual(
          report.unmeasured,
          [],
          `${label}: unmeasurable paint ${JSON.stringify(report.unmeasured.slice(0, 5))}`,
        );
        // Heading, guide titles and counts must be visibly distinct from the surface they sit on.
        const surface = await page.evaluate(() => {
          const h1 = document.querySelector(".help-center h1");
          const title = document.querySelector(".help-center summary strong");
          return {
            h1: getComputedStyle(h1).color,
            title: getComputedStyle(title).color,
            shell: getComputedStyle(document.querySelector(".public-site-shell")).backgroundColor,
          };
        });
        assert.notEqual(surface.h1, surface.shell, `${label}: heading painted in the shell colour`);
        assert.notEqual(
          surface.title,
          surface.shell,
          `${label}: guide title painted in the shell colour`,
        );
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
          false,
          `${label}: horizontal overflow`,
        );
        await page.screenshot({ path: path.join(output, `help-${colorScheme}-${width}.png`) });
        await context.close();
        console.log(`PASS Site help contrast ${colorScheme} ${width}`);
      }
    }

    // ---- Finding 5: /studio launcher header fully inside the viewport --------------------------
    for (const width of WIDTHS) {
      const page = await browser.newPage({
        viewport: { width, height: HEIGHT[width] },
        isMobile: width < 700,
        hasTouch: width < 700,
      });
      await page.goto(origin + "/studio", { waitUntil: "load" });
      await page.locator(".launcher-topbar").waitFor({ state: "visible" });
      const geometry = await page.evaluate(() =>
        [...document.querySelectorAll(".launcher-topbar a")].map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            label: element.getAttribute("aria-label") || element.textContent.trim(),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            innerWidth,
          };
        }),
      );
      assert.ok(
        geometry.some((item) => /Hotline/.test(item.label)),
        `${width}px: hotline missing`,
      );
      assert.ok(
        geometry.some((item) => /email/i.test(item.label)),
        `${width}px: email missing`,
      );
      for (const item of geometry) {
        assert.ok(
          item.left >= 0 && item.right <= width,
          `${width}px: "${item.label}" clipped ${JSON.stringify(item)}`,
        );
        if (width < 700)
          assert.ok(
            item.width >= 44 && item.height >= 44,
            `${width}px: "${item.label}" touch target ${JSON.stringify(item)}`,
          );
      }
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
        `${width}px: /studio overflows`,
      );
      await page.close();
      console.log(`PASS Site /studio launcher header ${width}`);
    }

    // ---- Finding 7: the closed assistant never covers content at first paint --------------------
    // Marketing routes own the assistant; the Site auth routes deliberately render none (login,
    // register and contact WITH the assistant are Studio surfaces, gated by the Studio audits).
    const surfaces = ["/", "/tro-giup"];
    const assistantFreeSurfaces = ["/dang-nhap", "/dang-ky", "/quen-mat-khau"];
    for (const width of WIDTHS.filter((value) => value < 700)) {
      for (const route of surfaces) {
        const page = await browser.newPage({
          viewport: { width, height: HEIGHT[width] },
          isMobile: true,
          hasTouch: true,
        });
        await page.route("**/api/v1/auth/refresh", (r) =>
          r.fulfill({ status: 401, json: { success: false, data: null } }),
        );
        await page.goto(origin + route, { waitUntil: "load" });
        await page.locator(".assistant-launcher").first().waitFor({ state: "attached" });
        await page.waitForTimeout(500);
        // Dismiss the analytics consent banner: it is its own, user-acknowledged layer.
        const cookies = page.getByRole("button", { name: "Chỉ cookie cần thiết", exact: true });
        if (await cookies.isVisible().catch(() => false)) await cookies.click();
        await assertClosedAssistantClear(page, `${width}px ${route}`);
        // The assistant stays reachable: from the page it is a real, focusable, labelled button.
        const probe = await page.evaluate(closedAssistantProbe);
        assert.equal(probe.label, "Mở Trợ lý AI LIVENTO", `${width}px ${route}: launcher label`);
        // The in-flow launcher must sit fully inside the viewport width (a legacy 2x42px dock grid
        // once pushed it to x=-6) and be a real >=44px target.
        assert.ok(
          probe.rect.left >= 0 &&
            probe.rect.left + probe.rect.width <= width &&
            probe.rect.width >= 44 &&
            probe.rect.height >= 44,
          `${width}px ${route}: launcher outside viewport or too small ${JSON.stringify(probe.rect)}`,
        );
        await page.locator(".assistant-launcher").click();
        await page.locator(".assistant-panel").waitFor({ state: "visible" });
        const panel = await page
          .locator(".assistant-panel")
          .evaluate((el) => el.getBoundingClientRect().toJSON());
        assert.ok(
          panel.left >= -1 &&
            panel.right <= width + 1 &&
            panel.top >= -1 &&
            panel.bottom <= HEIGHT[width] + 1,
          `${width}px ${route}: panel clipped ${JSON.stringify(panel)}`,
        );
        await page.keyboard.press("Escape");
        await page.locator(".assistant-panel").waitFor({ state: "detached" });
        // Focus is restored on the next task after the panel unmounts, so poll (bounded) instead of racing it.
        await page
          .waitForFunction(
            () => document.activeElement === document.querySelector(".assistant-launcher"),
            null,
            { timeout: 2000 },
          )
          .catch(() => assert.fail(`${width}px ${route}: focus not restored to the launcher`));
        await page.close();
        console.log(`PASS Site closed assistant clear ${width} ${route}`);
      }
    }
    for (const width of WIDTHS.filter((value) => value < 700)) {
      for (const route of assistantFreeSurfaces) {
        const page = await browser.newPage({
          viewport: { width, height: HEIGHT[width] },
          isMobile: true,
          hasTouch: true,
        });
        await page.route("**/api/v1/auth/refresh", (r) =>
          r.fulfill({ status: 401, json: { success: false, data: null } }),
        );
        await page.goto(origin + route, { waitUntil: "load" });
        await page.locator("main, form").first().waitFor({ state: "visible" });
        await page.waitForTimeout(500);
        assert.equal(
          await page.locator(".assistant-launcher, .livento-assistant").count(),
          0,
          `${width}px ${route}: unexpected assistant layer`,
        );
        await page.close();
        console.log(`PASS Site auth route has no assistant layer ${width} ${route}`);
      }
    }
  } finally {
    await browser.close();
  }
} finally {
  server?.kill();
}
