import { inspectAssistantStates } from "../../../tools/assistant-acceptance.mjs";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const baseURL = process.env.LIVENTO_VISUAL_BASE_URL || "http://localhost:4180";
const output = fileURLToPath(new URL("../../../output/playwright/next-shadow/", import.meta.url));
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ headless: true });
const cases = [
  { name: "home-desktop", path: "/", viewport: { width: 1440, height: 1000 } },
  { name: "home-mobile", path: "/", viewport: { width: 390, height: 844 }, menu: true },
  { name: "login-desktop", path: "/dang-nhap", viewport: { width: 1440, height: 1000 } },
  { name: "login-mobile", path: "/dang-nhap", viewport: { width: 390, height: 844 } },
  { name: "studio-desktop", path: "/studio", viewport: { width: 1440, height: 1000 } },
  { name: "studio-mobile", path: "/studio", viewport: { width: 390, height: 844 } },
];
const failures = [];

try {
  for (const item of cases) {
    const page = await browser.newPage({ viewport: item.viewport, reducedMotion: "no-preference" });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto(`${baseURL}${item.path}`, {
      waitUntil: "domcontentloaded",
      timeout: 20_000,
    });
    await page.waitForTimeout(800);
    if (!response?.ok()) failures.push(`${item.name}: HTTP ${response?.status() ?? "unknown"}`);
    if (item.menu) {
      const menu = page.getByRole("button", { name: "Mở menu" });
      if (await menu.isVisible()) await menu.click();
      else failures.push(`${item.name}: nút menu mobile không hiển thị`);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    if (overflow > 1) failures.push(`${item.name}: tràn ngang ${overflow}px`);
    const visibleText = await page.locator("body").innerText();
    if (/\p{Extended_Pictographic}/u.test(visibleText))
      failures.push(`${item.name}: có emoji hiển thị`);
    if (errors.length) failures.push(`${item.name}: ${errors.join(" | ")}`);
    await page.screenshot({ path: path.join(output, `${item.name}.png`), fullPage: true });
    await page.close();
  }
} catch (error) {
  const assistantEvidence = [];
  for (const width of [360, 390, 768, 1024, 1366, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    try {
      await page.goto(baseURL + "/", {
        waitUntil: "domcontentloaded",
        timeout: 20_000,
      });
      await page.locator(".assistant-launcher").waitFor();
      assistantEvidence.push(
        await inspectAssistantStates(page, path.join(output, "assistant-states-" + width + ".png")),
      );
    } finally {
      await page.close();
    }
  }
  await writeFile(
    path.join(output, "assistant-states.json"),
    JSON.stringify(assistantEvidence, null, 2),
  );
  await browser.close();
  throw error;
}

await browser.close();
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`Next shadow visual checks passed: ${cases.length}/${cases.length}`);
