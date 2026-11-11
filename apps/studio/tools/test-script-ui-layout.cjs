// Layout measurements for the script creation screen (real app shell + every stylesheet).
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_SCRIPT_UI_PORT || "46229";
const origin = `http://127.0.0.1:${port}`;
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    port,
    "--strictPort",
  ],
  { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "",
  browser;
server.stdout.on("data", (x) => (log += x));
server.stderr.on("data", (x) => (log += x));
const cases = ["parts", "exhausted", "approved", "gate", "running", "noperm", "empty", "waiting"];

// Runs in the page: returns a list of layout problems.
function measure() {
  const problems = [];
  const root = document.querySelector(".merchant-script");
  if (!root) return ["missing .merchant-script"];
  const rect = (el) => el.getBoundingClientRect();
  const shown = (el) => rect(el).width > 0 && rect(el).height > 0;
  if (document.documentElement.scrollWidth > innerWidth) problems.push("horizontal scroll");
  // 1. Tap targets: every visible control is at least 44px tall.
  for (const el of root.querySelectorAll("button, summary, textarea")) {
    if (!shown(el)) continue;
    const r = rect(el);
    if (r.height < 43.5)
      problems.push(`target ${Math.round(r.height)}px: ${el.textContent.trim() || el.tagName}`);
    if (r.right > rect(root).right + 0.5)
      problems.push("control overflows card: " + el.textContent);
  }
  // 2. Action rows: buttons that share a row share top and height (same baseline).
  const rows = [...root.querySelectorAll(".merchant-script-part-actions, .studio-step-footer")];
  for (const row of rows) {
    const buttons = [...row.querySelectorAll(":scope > button")].filter(shown);
    const lines = new Map();
    for (const b of buttons) {
      const r = rect(b);
      const key = Math.round(r.top / 10);
      lines.set(key, [...(lines.get(key) || []), r]);
    }
    for (const line of lines.values()) {
      const tops = line.map((r) => r.top);
      const heights = line.map((r) => r.height);
      if (Math.max(...tops) - Math.min(...tops) > 1) problems.push("buttons not on one line");
      if (Math.max(...heights) - Math.min(...heights) > 1)
        problems.push("buttons differ in height");
    }
  }
  // 3. Cards: textareas fill their card equally; cards in one group are evenly spaced.
  const cards = [...root.querySelectorAll(".merchant-script-part")].filter(shown);
  for (const card of cards) {
    const area = card.querySelector("textarea");
    if (!area) continue;
    const c = rect(card);
    const t = rect(area);
    if (Math.abs(t.left - c.left - (c.right - t.right)) > 1.5)
      problems.push("textarea not centered in card");
  }
  const widths = cards.map((c) => Math.round(rect(c.querySelector("textarea") || c).width));
  const byParent = new Map();
  for (const card of cards)
    byParent.set(card.parentElement, [...(byParent.get(card.parentElement) || []), card]);
  for (const [, list] of byParent) {
    for (let i = 1; i < list.length; i++)
      if (Math.abs(rect(list[i]).left - rect(list[0]).left) > 1)
        problems.push("cards not left-aligned");
    const gaps = list.slice(1).map((c, i) => Math.round(rect(c).top - rect(list[i]).bottom));
    if (gaps.length > 1 && Math.max(...gaps) - Math.min(...gaps) > 1)
      problems.push("uneven card spacing " + gaps);
  }
  if (new Set(widths).size > 1) problems.push("textarea widths differ " + [...new Set(widths)]);
  return problems;
}

(async () => {
  try {
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    browser = await chromium.launch({ headless: true });
    const output = path.join(cwd, "test-results/script-ui-layout");
    fs.mkdirSync(output, { recursive: true });
    for (const width of [390, 1280])
      for (const name of cases) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(`${origin}/tools/fixtures/script-ui-audit.html?case=${name}`);
        await page.locator(".merchant-script").waitFor();
        await page.waitForTimeout(500);
        if (name === "parts") {
          // Open the folded group and the intent chooser so their controls are measured too.
          await page.locator("details.merchant-script-group > summary").click();
          await page.getByRole("button", { name: "Tạo lại phần này" }).first().click();
          await page.getByRole("group", { name: "Chọn ý cho phần này" }).waitFor();
        }
        const problems = await page.evaluate(measure);
        assert.deepEqual(problems, [], `${name} @${width}: ${problems.join("; ")}`);
        assert.equal(errors.length, 0, errors.join("\n"));
        await page.screenshot({
          path: path.join(output, `${name}-${width}.png`),
          fullPage: true,
        });
        await page.close();
      }
    console.log("script ui layout ok");
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
