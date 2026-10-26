const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const baseURL = process.env.LIVENTO_VISUAL_BASE_URL || "http://127.0.0.1:4174";
const studioBaseURL = process.env.LIVENTO_STUDIO_VISUAL_BASE_URL || baseURL;
const browserPath = process.env.LIVENTO_BROWSER_PATH;
const surfaceFilter = new Set(
  (process.env.LIVENTO_VISUAL_SURFACES || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
);
const outputDirectory = path.resolve(__dirname, "../../../output/playwright");

async function inspectSurface(browser, surface, viewport) {
  const surfaceBaseURL = surface.baseURL || baseURL;
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.setDefaultTimeout(15000);
  const consoleErrors = [];
  const pageErrors = [];
  const failedResponses = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400)
      failedResponses.push({ status: response.status(), url: response.url() });
  });

  await page.goto(`${surfaceBaseURL}${surface.path}`, { waitUntil: "domcontentloaded" });
  await page.locator(surface.selector).first().waitFor({ state: "visible" });
  if (surface.action) await surface.action(page);
  await page.waitForTimeout(500);

  const screenshotName = `${surface.name}-${viewport.width <= 480 ? "mobile" : "desktop"}.png`;
  const screenshotPath = path.join(outputDirectory, screenshotName);
  await page.screenshot({ path: screenshotPath, fullPage: true });
  const metrics = await page.evaluate(
    ({ selector, requiredText }) => {
      const element = document.querySelector(selector);
      const bounds = element?.getBoundingClientRect();
      const text = document.body.innerText.replace(/\s+/g, " ").trim();
      return {
        title: document.title,
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyHeight: document.body.scrollHeight,
        surfaceWidth: bounds?.width || 0,
        surfaceLeft: bounds?.left || 0,
        surfaceRight: bounds?.right || 0,
        requiredTextPresent: requiredText.every((value) =>
          text.toLocaleLowerCase("vi").includes(value.toLocaleLowerCase("vi")),
        ),
        emojiPresent: /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text),
      };
    },
    { selector: surface.selector, requiredText: surface.requiredText },
  );
  await page.close();

  const overflow = metrics.documentWidth > metrics.viewportWidth + 1;
  const applicationConsoleErrors = consoleErrors.filter(
    (message) => !message.startsWith("Failed to load resource:"),
  );
  const unexpectedResponses = failedResponses.filter((response) => {
    if (response.url.startsWith(`${surfaceBaseURL}/api/`)) return false;
    return !response.url.startsWith(`${surfaceBaseURL}/healthz`);
  });
  if (
    applicationConsoleErrors.length ||
    pageErrors.length ||
    unexpectedResponses.length ||
    overflow ||
    !metrics.requiredTextPresent ||
    metrics.emojiPresent
  ) {
    throw new Error(
      JSON.stringify({
        surface: surface.name,
        viewport,
        applicationConsoleErrors,
        pageErrors,
        unexpectedResponses,
        overflow,
        ...metrics,
      }),
    );
  }
  return {
    surface: surface.name,
    viewport,
    screenshotPath,
    applicationConsoleErrors,
    pageErrors,
    expectedAPIFailures: failedResponses.length,
    ...metrics,
  };
}

async function main() {
  fs.mkdirSync(outputDirectory, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: browserPath || undefined,
  });
  const surfaces = [
    {
      name: "home",
      path: "/",
      selector: ".marketing-hero",
      requiredText: ["LIVENTO", "Người dẫn AI livestream", "0965258279", "support@livento.id.vn"],
      action: async (page) => {
        const viewportHeight = page.viewportSize()?.height || 800;
        let documentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y < documentHeight; y += Math.max(320, Math.floor(viewportHeight * 0.72))) {
          await page.evaluate(
            (scrollY) => window.scrollTo({ top: scrollY, behavior: "instant" }),
            y,
          );
          await page.waitForTimeout(80);
          documentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
        }
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      },
    },
    {
      name: "contact",
      path: "/lien-he",
      selector: ".contact-layout",
      requiredText: ["Hotline", "0965258279", "support@livento.id.vn", "Gửi yêu cầu tư vấn"],
    },
    {
      name: "download",
      path: "/tai-ung-dung",
      selector: ".download-layout",
      requiredText: ["LIVENTO trên mọi thiết bị", "Mở Studio", "Cài đặt ứng dụng"],
      action: async (page) => {
        const viewportHeight = page.viewportSize()?.height || 800;
        const documentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y < documentHeight; y += Math.max(320, Math.floor(viewportHeight * 0.72))) {
          await page.evaluate(
            (scrollY) => window.scrollTo({ top: scrollY, behavior: "instant" }),
            y,
          );
          await page.waitForTimeout(80);
        }
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      },
    },
    {
      name: "studio-launcher",
      baseURL: studioBaseURL,
      path: "/studio",
      selector: ".studio-project-launcher",
      requiredText: ["Studio LIVENTO", "Phiên mới", "Phiên của bạn"],
    },
    {
      name: "studio-project",
      baseURL: studioBaseURL,
      path: "/studio",
      selector: ".guided-studio",
      requiredText: ["Tài khoản", "Đúng phiên", "Bình luận", "Người dẫn AI"],
      action: async (page) => {
        await page.locator(".studio-project-card-main").first().click();
        await page.locator(".studio-comment-readiness").waitFor({ state: "visible" });
      },
    },
  ].filter((surface) => surfaceFilter.size === 0 || surfaceFilter.has(surface.name));
  const viewports = [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
  ];
  const results = [];
  try {
    for (const surface of surfaces) {
      for (const viewport of viewports)
        results.push(await inspectSurface(browser, surface, viewport));
    }
  } finally {
    await browser.close();
  }
  process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
