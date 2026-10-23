// Local-only picker fixture: real public JPEGs, both widths and color schemes.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");

const cwd = path.resolve(__dirname, "..");
const port = 46238;
const origin = `http://127.0.0.1:${port}`;
const fixture = path.join(__dirname, ".avatar-thumbnails.html");
const output = path.resolve(cwd, "../../output/playwright/avatar-thumbnails");
fs.writeFileSync(
  fixture,
  `<!doctype html><html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="img-src 'self'">
<style>
body { padding:24px; } main { max-width:760px; margin:auto; }
/* Studio currently has a dark palette; exercise the picker against light tokens too. */
@media (prefers-color-scheme: light) { html:root {
color-scheme:light; --paper:#10213f; --muted:#445b78; --panel:#fff;
--line:#c9d9ea; --cyan:#245da8; --ink-980:#eaf2fc; --ink-950:#f4f8ff;
} html body { background:#f4f8ff; } }
</style></head><body><main><h1>Chọn nhân vật AI</h1><div id="root"></div></main>
<script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {AvatarPicker} from '/src/components/studio/AvatarPicker.tsx';
await import('/src/styles.scss');
const items = ['nhat-anh','nu-mac-dinh'].map((slug,i)=>({id:slug,slug,
display_name:i?'Nữ mặc định':'Nhật Anh',gender:i?'female':'male',language:'vi',
sample_line:'Xin chào cả nhà.',tier:'standard',eligible:true,thumbnail_url:'/avatars/'+slug+'.jpg'}));
function Fixture(){const [value,setValue]=React.useState('nhat-anh');
const [url,setUrl]=React.useState(items[0].thumbnail_url); window.setThumbnail=setUrl;
return React.createElement(AvatarPicker,{idPrefix:'demo',label:'Nhân vật AI',
items:[{...items[0],thumbnail_url:url},items[1]],value,onChange:item=>setValue(item.id)});}
createRoot(document.getElementById('root')).render(React.createElement(Fixture));
</script></body></html>`,
);
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    "--strictPort",
  ],
  { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "";
server.stdout.on("data", (x) => (log += x));
server.stderr.on("data", (x) => (log += x));

(async () => {
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(ready, log);
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.LIVENTO_BROWSER_PATH || undefined,
    });
    fs.mkdirSync(output, { recursive: true });
    for (const width of [390, 1280])
      for (const colorScheme of ["light", "dark"]) {
        const page = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme });
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.goto(origin + "/tools/.avatar-thumbnails.html");
        const images = page.locator(".avatar-card img");
        assert.equal(
          await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme),
          colorScheme,
        );
        await images.first().waitFor();
        await page.waitForFunction(
          () =>
            [...document.querySelectorAll(".avatar-card img")].length === 2 &&
            [...document.querySelectorAll(".avatar-card img")].every(
              (i) => i.complete && i.naturalWidth === 634 && i.naturalHeight === 1024,
            ),
        );
        assert.equal(await images.first().getAttribute("alt"), "Ảnh đại diện của Nhật Anh");
        for (const image of await images.all()) {
          const box = await image.boundingBox();
          assert.ok(Math.abs(box.width - box.height) < 1, "Square image without distortion");
          assert.equal(await image.evaluate((i) => getComputedStyle(i).objectFit), "cover");
          assert.equal(await image.getAttribute("decoding"), "async");
          assert.equal(await image.getAttribute("loading"), "lazy");
        }
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
        );
        for (const slug of ["nhat-anh", "nu-mac-dinh"]) {
          const response = await page.request.get(origin + "/avatars/" + slug + ".jpg");
          assert.equal(response.status(), 200);
          assert.match(response.headers()["content-type"], /^image\/jpeg/);
          assert.deepEqual(
            await response.body(),
            fs.readFileSync(path.join(cwd, "public/avatars", slug + ".jpg")),
          );
        }
        await page.screenshot({
          path: path.join(output, `${width}-${colorScheme}.png`),
          fullPage: true,
        });
        // Force a real image load failure, then replace the URL without remounting the picker.
        await page.route("**/avatars/broken.jpg", (route) =>
          route.fulfill({ status: 404, body: "" }),
        );
        await page.evaluate(() => window.setThumbnail("/avatars/broken.jpg"));
        await page.locator(".avatar-card__placeholder").waitFor();
        assert.equal(await images.count(), 1);
        await page.evaluate(() => window.setThumbnail("/avatars/nhat-anh.jpg"));
        await page.waitForFunction(
          () => document.querySelector(".avatar-card img")?.naturalWidth === 634,
        );
        await page.getByRole("radio", { name: /Nữ mặc định/ }).click();
        assert.equal(
          await page.getByRole("radio", { name: /Nữ mặc định/ }).getAttribute("aria-checked"),
          "true",
        );
        assert.deepEqual(errors, []);
        console.log(
          `PASS avatar thumbnails ${width}px ${colorScheme}: JPEG, CSP self, square crop, fallback/recovery, selection`,
        );
        await page.close();
      }
  } finally {
    await browser?.close();
    server.kill(); // Only the Vite process spawned by this test.
    fs.rmSync(fixture, { force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
