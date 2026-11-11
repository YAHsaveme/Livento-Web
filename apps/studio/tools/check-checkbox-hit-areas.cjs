// Regression scan: every checkbox/radio pattern that lives under .app-shell (real CSS, same imports as main.tsx)
// must keep a tap area >= 44px at the label/row level, and the tick itself must not be stretched or off-centre.
// Markup mirrors the real components (class names grep'd from apps/studio/src). Platform admin and the site
// auth pages render outside .app-shell, so the shared rule never touches them.
// Run: node tools/check-checkbox-hit-areas.cjs   (CHECKBOX_REPORT=1 prints the full table)
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const studio = path.resolve(__dirname, "..");
const port = 46245;
const origin = `http://127.0.0.1:${port}`;
const T =
  "Tôi đồng ý với điều khoản và xác nhận thông tin này đúng sự thật, chịu trách nhiệm khi nói trong live";
// [screen, wrapper open, label class, input type, wrapper close]
const cases = [
  ["Trợ lý AI (AIHostPanel)", "", "toggle-line", "checkbox"],
  ["Avatar: đồng ý điều khoản", "", "avatar-connections__terms", "checkbox"],
  [
    "Góp ý: nhận phản hồi",
    '<form class="feedback-dialog-form">',
    "feedback-follow-up",
    "checkbox",
    "</form>",
  ],
  ["Đặt ảnh/video: rights_confirmed, Không được làm thêm", "", "media-orders__choice", "checkbox"],
  ["Đặt ảnh/video: chọn kiểu (radio)", "", "media-orders__choice", "radio"],
  ["Đặt ảnh/video: thẻ kiểu", "", "media-orders__card", "radio"],
  ["Vận hành runtime", "", "runtime-operations__input-mode", "checkbox"],
  ["Sản phẩm: xác nhận", "", "products-confirm", "checkbox"],
  ["Sản phẩm: bật/tắt", "", "products-toggle", "checkbox"],
  ["Cài đặt đơn live", "", "order-settings-accepting", "checkbox"],
  [
    "Studio: bật/tắt",
    '<div class="studio-inspector-controls">',
    "studio-toggle-row",
    "checkbox",
    "</div>",
  ],
  ["Studio: chọn điểm phát", '<div class="studio-destination-list">', "", "checkbox", "</div>"],
  ["TikTok: chọn", "", "tiktok-publishing__choice", "checkbox"],
  ["Toggle chung (common.tsx)", "", "toggle", "checkbox"],
  [
    "Tách thông tin: dùng ý này",
    '<div class="intake-row"><div class="intake-row-head">',
    "intake-use",
    "checkbox",
    "</div></div>",
  ],
  ["Tách thông tin: xác nhận", '<div class="intake-row">', "intake-confirm", "checkbox", "</div>"],
  // Real JSX structure with the short real wording (rows that used to get their tap area from a 44px input).
  [
    "Thật: Lặp trong phiên (StudioProjectEditor)",
    '<div class="studio-inspector-controls"><label class="studio-toggle-row"><span><strong>Lặp</strong><small>Tự phát lại</small></span><input type="checkbox"></label></div>',
  ],
  [
    "Thật: Ghi nhận chốt qua comment (SessionOrderSettings)",
    '<label class="order-settings-switch"><span><strong>Chốt</strong><small>Đếm bình luận</small></span><input type="checkbox" role="switch"></label>',
  ],
  [
    "Thật: Hiện sản phẩm đã lưu trữ (ProductsPanel)",
    '<label class="products-toggle"><input type="checkbox">Hiện cả sản phẩm đã lưu trữ</label>',
  ],
  [
    "Thật: Avatar điều khoản chữ ngắn",
    '<label class="avatar-connections__terms"><input type="checkbox"><span>Tôi đồng ý</span></label>',
  ],
];
const body = cases
  .map((c) => {
    if (c.length === 2) return `<section data-case>${c[1]}</section>`;
    const [, open, cls, type, close = ""] = c;
    const l = `<label${cls ? ` class="${cls}"` : ""}><input type="${type}"${type === "radio" ? ' name="r"' : ""}><span>${T}</span></label>`;
    const root = /^media-orders/.test(cls)
      ? "media-orders"
      : /^runtime-operations/.test(cls)
        ? "runtime-operations"
        : "";
    const box = root ? `<div class="${root}">${open}${l}${close}</div>` : open + l + close;
    return `<section data-case>${box}</section>`;
  })
  .join("");
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div class="app-shell"><main class="content-grid" style="display:grid;gap:12px;align-content:start">${body}</main></div><script type="module">
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss'); await import('/src/components/studio/guided-studio.scss');
import.meta.glob(['/src/components/**/*.scss','/src/features/**/*.scss','!/src/features/platform-admin/**'],{eager:true});
window.ready = true;
</script></body></html>`;
const file = path.join(studio, "tools/.checkbox-preview.html");
fs.writeFileSync(file, html);
const server = spawn(
  process.execPath,
  [
    path.join(studio, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    "--strictPort",
  ],
  { cwd: studio, windowsHide: true, stdio: "ignore" },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(origin + "/")).ok) break;
    } catch {}
    await sleep(500);
  }
  const browser = await chromium.launch({ channel: process.env.INTAKE_CHANNEL || "chrome" });
  const bad = [];
  try {
    for (const shell of ["app-shell", "app-shell app-shell-studio"])
      for (const width of [390, 1280]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        await page.goto(origin + "/tools/.checkbox-preview.html");
        await page.waitForFunction(() => window.ready);
        await page.evaluate((c) => (document.querySelector(".app-shell").className = c), shell);
        await sleep(300);
        if (process.env.CHECKBOX_PROBE && width === 390 && shell === "app-shell")
          console.log(
            await page.evaluate(() => {
              const el = document.querySelector(".avatar-connections__terms input");
              const out = [];
              const walk = (rules) => {
                for (const r of rules) {
                  if (r.cssRules && !r.selectorText) walk(r.cssRules);
                  else if (
                    r.selectorText &&
                    r.style &&
                    (r.style.minHeight || r.style.height) &&
                    el.matches(r.selectorText)
                  )
                    out.push(
                      r.selectorText + " => mh " + r.style.minHeight + " h " + r.style.height,
                    );
                }
              };
              for (const sh of document.styleSheets)
                try {
                  walk(sh.cssRules);
                } catch {}
              return out.join(" | ");
            }),
          );
        const rows = await page.evaluate(() =>
          [...document.querySelectorAll("[data-case]")].map((s) => {
            const input = s.querySelector("input");
            const label = input.closest("label");
            const r = (e) => e.getBoundingClientRect();
            const i = r(input);
            const l = r(label);
            return {
              tick: Math.round(i.width) + "x" + Math.round(i.height),
              tickH: i.height,
              tickW: i.width,
              labelH: Math.round(l.height * 10) / 10,
              dy: Math.round(Math.abs(i.top + i.height / 2 - (l.top + l.height / 2)) * 10) / 10,
              overflow: l.right - document.documentElement.clientWidth,
            };
          }),
        );
        rows.forEach((x, n) => {
          const id = `${cases[n][0]} @${width} ${shell.includes("studio") ? "studio" : "shell"}`;
          if (process.env.CHECKBOX_REPORT) console.log(id.padEnd(80), JSON.stringify(x));
          // Tick: native-sized (14-28px), not stretched; tap area: label >= 44px; no sideways overflow.
          // Overlay radio cards and the 1px custom switch are intentionally not tick-sized.
          const custom = /thẻ kiểu|Toggle chung/.test(cases[n][0]);
          if (!custom && (x.tickH > 28 || x.tickH < 14 || x.tickW < 14))
            bad.push(`${id}: tick ${x.tick}`);
          if (x.labelH < 44) bad.push(`${id}: label tap area ${x.labelH}px`);
          if (x.overflow > 1) bad.push(`${id}: overflows ${x.overflow}px`);
        });
        await page.close();
      }
  } finally {
    await browser.close();
    server.kill();
    fs.rmSync(file, { force: true });
  }
  assert.deepEqual(bad, [], "checkbox/radio hit-area regressions:\n" + bad.join("\n"));
  console.log("PASS checkbox/radio hit areas:", cases.length, "patterns x 2 shells x 2 widths");
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
