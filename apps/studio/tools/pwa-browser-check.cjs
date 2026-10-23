const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const baseURL = process.env.LIVENTO_PWA_BASE_URL || "http://127.0.0.1:4174";
const browserPath = process.env.LIVENTO_BROWSER_PATH;

async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: browserPath || undefined,
  });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(15000);

  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  try {
    await page.goto(`${baseURL}/tai-ung-dung`, { waitUntil: "domcontentloaded" });
    await page.locator(".download-layout").waitFor({ state: "visible" });

    const manifest = await page.evaluate(async () => {
      const link = document.querySelector('link[rel="manifest"]');
      if (!(link instanceof HTMLLinkElement)) throw new Error("Manifest link missing");
      const response = await fetch(link.href, { cache: "no-store" });
      if (!response.ok) throw new Error(`Manifest returned ${response.status}`);
      return response.json();
    });
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.scope, "/");

    const registration = await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) throw new Error("Service workers are unavailable");
      const ready = navigator.serviceWorker.ready;
      const timeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Service worker activation timed out")), 10000),
      );
      const value = await Promise.race([ready, timeout]);
      return { scope: value.scope, active: Boolean(value.active) };
    });
    assert.equal(registration.scope, `${baseURL}/`);
    assert.equal(registration.active, true);

    // A navigation after activation confirms that the document is controlled.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".download-layout").waitFor({ state: "visible" });
    assert.equal(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)), true);

    const cacheEntries = await page.evaluate(async () => {
      const names = await caches.keys();
      const urls = [];
      for (const name of names) {
        const cache = await caches.open(name);
        const requests = await cache.keys();
        urls.push(...requests.map((request) => request.url));
      }
      return { names, urls };
    });
    assert.ok(cacheEntries.names.length > 0, "Expected at least one LIVENTO/Workbox cache");
    for (const slug of ["nhat-anh", "nu-mac-dinh"]) {
      assert.ok(cacheEntries.urls.some((url) => new URL(url).pathname === `/avatars/${slug}.jpg`));
    }
    assert.ok(cacheEntries.urls.every((url) => !new URL(url).pathname.startsWith("/api/")));
    assert.ok(
      cacheEntries.urls.every((url) => !/\.(?:mp4|webm|mov|m4a|mp3|wav)(?:$|\?)/i.test(url)),
    );

    await context.setOffline(true);
    await page.waitForFunction(() => navigator.onLine === false);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".download-layout").waitFor({ state: "visible" });
    await page.locator(".pwa-status-notice.is-offline").waitFor({ state: "visible" });
    const offlineAvatars = await page.evaluate(async () => {
      return Promise.all(
        ["nhat-anh", "nu-mac-dinh"].map(async (slug) => {
          const image = new Image();
          image.src = `/avatars/${slug}.jpg`;
          await image.decode();
          return [image.naturalWidth, image.naturalHeight];
        }),
      );
    });
    assert.deepEqual(offlineAvatars, [
      [634, 1024],
      [634, 1024],
    ]);
    const avatarPage = await context.newPage();
    try {
      const response = await avatarPage.goto(`${baseURL}/avatars/nhat-anh.jpg`);
      assert.match(response.headers()["content-type"], /^image\/jpeg/);
      await assert.rejects(
        () => avatarPage.goto(`${baseURL}/avatars/missing-avatar.jpg`),
        /ERR_INTERNET_DISCONNECTED|ERR_FAILED/,
        "Missing avatar navigation must not receive the offline SPA shell",
      );
    } finally {
      await avatarPage.close();
    }
    const offlineState = await page.evaluate(() => ({
      browserOnlineSignal: navigator.onLine,
      notice:
        document.querySelector(".pwa-status-notice")?.textContent?.replace(/\s+/g, " ").trim() ||
        "",
    }));
    assert.match(offlineState.notice, /Đang ngoại tuyến/);
    assert.match(await page.title(), /Tải LIVENTO/);
    await context.setOffline(false);

    assert.deepEqual(pageErrors, []);
    process.stdout.write(
      `${JSON.stringify(
        {
          manifest: manifest.name,
          serviceWorker: registration,
          cacheCount: cacheEntries.names.length,
          cachedRequests: cacheEntries.urls.length,
          apiCached: false,
          mediaCached: false,
          offlineNavigation: true,
          offlineNotice: offlineState.notice,
          pageErrors,
        },
        null,
        2,
      )}\n`,
    );
  } finally {
    await context.setOffline(false).catch(() => undefined);
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
