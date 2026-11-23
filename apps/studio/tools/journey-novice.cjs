// Exploratory walk of a brand-new seller through the real App. The API is a FIXTURE (in-page stubs,
// clearly NOT a real backend): products start empty and product create/update are stateful.
// Screenshots and the page text of every step go to ../../_artifacts/journey. It reuses the fixture
// page of tools/test-script-first.cjs. Run: node tools/journey-novice.cjs [width] [height] [steps.cjs]
// where steps.cjs exports async (ctx) => {} to drive the walk (ctx: page, step, snap, fx).
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");

const studio = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_JOURNEY_PORT || "46280";
const origin = `http://127.0.0.1:${port}`;
const out = path.resolve(studio, "../../../_artifacts/journey");
fs.mkdirSync(out, { recursive: true });

const source = fs.readFileSync(path.join(__dirname, "test-script-first.cjs"), "utf8");
let html = source.slice(source.indexOf("const appHtml = `") + "const appHtml = `".length);
html = html.slice(0, html.indexOf("`;\nconst htmlFile"));
const patch = (from, to) => {
  if (!html.includes(from)) throw new Error("fixture changed: " + from);
  html = html.replace(from, to);
};
patch("const item=(state)=>", "if(fx.emptyProducts) products.length=0;\nconst item=(state)=>");
patch(
  "createRoot(document.getElementById('root'))",
  `api.createProduct=async(_t,input)=>{calls.push('createProduct');await new Promise(r=>setTimeout(r,fx.slow||200));if(fx.failCreate){fx.failCreate=false;throw new ApiError('Máy chủ bận','INTERNAL_ERROR',500)}if(products.some(p=>p.name===input.name)) throw new ApiError('Sản phẩm trùng tên','PRODUCT_SKU_TAKEN',409);const p={id:'np'+products.length,tenant_id:tenant,status:'active',stock:0,approved_claims:0,pending_claims:0,claims:[],created_at:'',updated_at:'',short_description:'',description:'',...input};products.push(p);return p};
api.updateProduct=async(_t,id,input)=>{calls.push('updateProduct');const i=products.findIndex(p=>p.id===id);products[i]={...products[i],...input};return products[i]};
api.getProduct=async(_t,id)=>products.find(p=>p.id===id)||products[0];
createRoot(document.getElementById('root'))`,
);
const htmlFile = path.join(studio, "tools/.journey-app.html");

(async () => {
  fs.writeFileSync(htmlFile, html);
  const server = spawn(
    process.execPath,
    [
      path.join(studio, "node_modules/vite/bin/vite.js"),
      "--host",
      "127.0.0.1",
      "--port",
      port,
      "--strictPort",
    ],
    { cwd: studio, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  let log = "";
  server.stdout.on("data", (x) => (log += x));
  server.stderr.on("data", (x) => (log += x));
  for (let i = 0; i < 200; i++) {
    if (server.exitCode !== null) throw Error(log);
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const browser = await chromium.launch({ headless: true });
  try {
    const width = Number(process.argv[2] || 375);
    const height = Number(process.argv[3] || 812);
    const stepsFile = process.argv[4];
    const fx = { emptyProducts: process.env.EMPTY !== "0", ...JSON.parse(process.env.FX || "{}") };
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await context.addInitScript(
      ([value, open]) => {
        window.__fixture = value;
        if (open) sessionStorage.setItem("livento.studio.open-session", "s-1");
      },
      [fx, process.env.OPEN === "1"],
    );
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/studio")
        return route.fulfill({
          response: await route.fetch({ url: origin + "/tools/" + path.basename(htmlFile) }),
        });
      if (url.pathname.startsWith("/api/"))
        return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
      return route.continue();
    });
    let n = 0;
    const snap = async (name) => {
      n += 1;
      const base = path.join(out, String(n).padStart(2, "0") + "-" + name + "-" + width);
      await page.screenshot({ path: base + ".png", fullPage: process.env.FULL === "1" });
      fs.writeFileSync(base + ".txt", await page.locator("body").innerText());
      console.log("--", n, name);
    };
    // What a lazy beginner on a phone would trip over, measured (not guessed) at every step.
    const audit = () =>
      page.evaluate(() => {
        const visible = (el) => {
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
        };
        const nameOf = (el) => {
          const labelled = el.getAttribute("aria-labelledby");
          const byId = labelled
            ? labelled
                .split(" ")
                .map((id) => document.getElementById(id)?.textContent || "")
                .join(" ")
            : "";
          const forLabel = el.id
            ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent
            : "";
          const wrap = el.closest("label")?.textContent || "";
          const img = el.querySelector("img[alt]")?.getAttribute("alt") || "";
          return (
            el.getAttribute("aria-label") ||
            byId ||
            forLabel ||
            wrap ||
            el.textContent ||
            img ||
            el.getAttribute("title") ||
            ""
          ).trim();
        };
        const controls = [
          ...document.querySelectorAll("button, a[href], input, select, textarea, [role=button]"),
        ].filter(visible);
        const label = (el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]}`;
        const text = [...document.querySelectorAll("body *")]
          .filter(
            (el) =>
              visible(el) &&
              [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()),
          )
          .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 12);
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          unnamed: controls.filter((el) => !nameOf(el)).map(label),
          tiny: controls
            .filter((el) => el.type !== "checkbox" && el.type !== "radio")
            .map((el) => ({ el, r: el.getBoundingClientRect() }))
            .filter(({ r }) => r.height < 32 || r.width < 32)
            .map(
              ({ el, r }) =>
                `${label(el)} "${nameOf(el).slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`,
            ),
          smallText: [
            ...new Set(
              text.map(
                (el) =>
                  `${label(el)} ${getComputedStyle(el).fontSize} "${el.textContent.trim().slice(0, 24)}"`,
              ),
            ),
          ].slice(0, 6),
          disabledNoReason: controls
            .filter((el) => el.disabled && !el.getAttribute("aria-describedby") && !el.title)
            .map((el) => `"${nameOf(el).slice(0, 30)}"`),
        };
      });
    const step = async (name, fn) => {
      try {
        await fn();
      } catch (e) {
        console.log("STEP FAILED", name, String(e.message).split("\n")[0]);
      }
      await page.waitForTimeout(600);
      await snap(name);
      const found = await audit();
      fs.writeFileSync(
        path.join(out, String(n).padStart(2, "0") + "-" + name + "-" + width + ".audit.json"),
        JSON.stringify(found, null, 2),
      );
      console.log("   audit", JSON.stringify(found));
    };
    await page.goto(origin + "/studio");
    await page.waitForTimeout(2000);
    await snap("start");
    if (stepsFile) await require(path.resolve(stepsFile))({ page, step, snap, fx, errors });
    console.log("page errors:", errors);
  } finally {
    await browser.close();
    server.kill();
    fs.rmSync(htmlFile, { force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
