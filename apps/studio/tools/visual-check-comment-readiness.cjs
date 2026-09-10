const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const baseURL = process.env.LIVENTO_VISUAL_BASE_URL || "http://127.0.0.1:4174";
const browserPath = process.env.LIVENTO_BROWSER_PATH;
const outputDirectory = path.resolve(__dirname, "../../../output/playwright");

async function inspectPage(browser, name, viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto(`${baseURL}/studio`, { waitUntil: "networkidle" });
  await page.locator(".studio-project-card-main").first().click();
  await page.locator(".studio-comment-readiness").waitFor({ state: "visible" });
  await page.waitForTimeout(300);

  const screenshotPath = path.join(outputDirectory, `comment-readiness-${name}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: true });
  const result = await page.evaluate(() => {
    const element = document.querySelector(".studio-comment-readiness");
    const bounds = element?.getBoundingClientRect();
    return {
      text: element?.textContent?.replace(/\s+/g, " ").trim() || "",
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      readinessWidth: bounds?.width || 0,
      readinessLeft: bounds?.left || 0,
      readinessRight: bounds?.right || 0,
    };
  });
  await page.close();
  return { name, screenshotPath, consoleErrors, ...result };
}

async function main() {
  fs.mkdirSync(outputDirectory, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: browserPath || undefined,
  });
  try {
    const desktop = await inspectPage(browser, "desktop", { width: 1440, height: 1100 });
    const mobile = await inspectPage(browser, "mobile", { width: 390, height: 844 });
    process.stdout.write(`${JSON.stringify({ desktop, mobile }, null, 2)}\n`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
