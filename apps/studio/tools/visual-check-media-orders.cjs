// Visual + layout check of "Đơn của tôi", order detail and the upload area, in the real Studio wrappers.
// Usage: node tools/visual-check-media-orders.cjs [prefix]  (screenshots: <prefix><name>-<width>.png)
// Asserts: no horizontal overflow, every button/tab/summary at least 44px tall, no "credit" word.
const assert = require("node:assert/strict");
const path = require("node:path");
const zlib = require("node:zlib");
const { mkdirSync } = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46232";
const prefix = process.argv[2] || path.join(cwd, "test-results/media-orders/orders-ui-");
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46232",
    "--strictPort",
  ],
  { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "";
server.stdout.on("data", (d) => (log += d));
server.stderr.on("data", (d) => (log += d));

// Solid-colour PNG of any size (zlib + crc32).
function png(w, h) {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = table[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 200)]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const ok = (data, status = 200) => ({ status, json: { success: true, data } });
const day = 86400000;
const iso = (offset) => new Date(Date.now() + offset).toISOString();
const cfg = {
  enabled: true,
  form_version: 2,
  max_photo_quantity: 10,
  max_video_quantity: 10,
  max_photo_inputs: 10,
  max_video_inputs: 5,
  max_input_bytes: 10485760,
  input_content_types: ["image/jpeg", "image/png", "image/webp"],
  fix_window_days: 7,
  retention_days: 30,
};
const file = (id, role, name) => ({
  id,
  role,
  file_name: name,
  content_type: "image/png",
  size_bytes: 1000,
  status: "ready",
  created_at: "",
});
const photoForm = {
  form_version: 2,
  rights_confirmed: true,
  product_name: "Serum dưỡng ẩm Hyaluronic 30ml",
  product_type: "Mỹ phẩm, làm đẹp",
  selling_points: "Cấp ẩm 24 giờ, không nhờn, hợp da nhạy cảm",
  colors_materials: "Chai thủy tinh trắng, nắp bạc",
  product_size: "Cao 12 cm",
  purpose: "shopee",
  placement: "listing",
  aspect_ratio: "1:1",
  style_preset: "white_clean",
  image_role: "mixed",
  mix_allocation: { cover: 2, detail: 2, lifestyle: 2 },
  overlay_text: "Giảm 20%",
  overlay_position: "ai_choose",
  logo_mode: "add_logo",
  avoid_options: ["add_props"],
  customer_notes: "Giữ đúng màu nắp bạc, không đổi nhãn.",
  primary_file_id: "i-1",
  logo_file_id: "i-6",
  risk_flags: ["overlay_text", "add_logo", "low_res_input"],
};
const videoForm = {
  form_version: 2,
  rights_confirmed: true,
  product_name: "Ấm đun siêu tốc Inox 1.8L",
  product_type: "Đồ gia dụng, nhà bếp",
  selling_points: "Đun sôi nhanh, tự ngắt an toàn",
  colors_materials: "Inox bạc",
  purpose: "facebook",
  placement: "story",
  aspect_ratio: "9:16",
  style_preset: "warm_cozy",
  video_type: "demo",
  opening_style: "problem_solution",
  pace: "fast",
  opening_scene: "Bếp buổi sáng, nước sôi trong 3 phút",
  audio_mode: "voiceover_music",
  music: "upbeat",
  voice: "female_north",
  script_mode: "customer_provides",
  script_text: "Ấm đun siêu tốc sôi chỉ sau 3 phút, tự ngắt an toàn.",
  subtitles: "on",
  cta_type: "promo",
  cta: "Mua ngay, giảm 15%",
  risk_flags: ["demo_video", "custom_script"],
};
const base = {
  info_request: null,
  delivery_note: null,
  delivered_at: null,
  fix_deadline: null,
  files_expire_at: null,
  refund_state: null,
  files: [],
  fix_request: null,
  history: [],
  created_at: iso(-2 * day),
  updated_at: iso(-day),
};
const inputs = (n) =>
  Array.from({ length: n }, (_, i) =>
    file(`i-${i + 1}`, "input", `san-pham-${i + 1}-mat-truoc-rat-dai-ten-file.jpg`),
  );
const photo = { order_type: "photo", unit_kind: "photo", form: photoForm };
const video = { order_type: "video", unit_kind: "video", form: videoForm };
const orders = [
  {
    ...base,
    ...photo,
    id: "o-new",
    code: "NEW0001",
    quantity: 6,
    units_charged: 6,
    status: "new",
    files: inputs(6),
    created_at: iso(-3600000),
    history: [{ type: "created", created_at: iso(-3600000) }],
  },
  {
    ...base,
    ...video,
    id: "o-prog",
    code: "VID0002",
    quantity: 1,
    units_charged: 1,
    status: "in_progress",
    files: inputs(3),
    history: [
      { type: "created", created_at: iso(-day) },
      { type: "claimed", created_at: iso(-day / 2) },
    ],
  },
  {
    ...base,
    ...photo,
    id: "o-info",
    code: "ZZ990003",
    quantity: 1,
    units_charged: 1,
    status: "needs_info",
    files: inputs(2),
    info_request: "Cần ảnh mặt sau của sản phẩm và ảnh chụp rõ nhãn thành phần.",
    history: [
      { type: "created", created_at: iso(-day) },
      { type: "needs_info", created_at: iso(-3600000) },
    ],
  },
  {
    ...base,
    ...photo,
    id: "o-done",
    code: "AB12CD34",
    quantity: 6,
    units_charged: 6,
    status: "delivered",
    delivered_at: iso(-day),
    fix_deadline: iso(5 * day),
    files_expire_at: iso(25 * day),
    delivery_note: "Đã giao 6 ảnh, ảnh thứ 3 là bản chính.",
    files: [
      ...inputs(6),
      ...Array.from({ length: 6 }, (_, i) => file(`r-${i + 1}`, "result", `ket-qua-${i + 1}.png`)),
    ],
    history: [
      { type: "created", created_at: iso(-3 * day) },
      { type: "delivered", created_at: iso(-day) },
    ],
  },
  {
    ...base,
    ...video,
    id: "o-vdone",
    code: "VD440005",
    quantity: 2,
    units_charged: 2,
    status: "delivered",
    delivered_at: iso(-2 * day),
    fix_deadline: iso(4 * day),
    files_expire_at: iso(24 * day),
    files: [
      ...inputs(2),
      file("r-v1", "result", "video-1.mp4"),
      file("r-v2", "result", "video-2.mp4"),
    ],
    history: [{ type: "delivered", created_at: iso(-2 * day) }],
  },
  {
    ...base,
    ...photo,
    id: "o-redo",
    code: "RD770006",
    quantity: 2,
    units_charged: 2,
    status: "redo_in_progress",
    delivered_at: iso(-3 * day),
    fix_deadline: iso(3 * day),
    files_expire_at: iso(20 * day),
    files: [...inputs(2), file("r-9", "result", "ket-qua-1.png")],
    fix_request: {
      reason: "text_logo_wrong",
      file_ids: ["r-9"],
      note: "Logo bị sai chữ",
      status: "requested",
      decision_reason: null,
    },
  },
  {
    ...base,
    ...video,
    id: "o-ref",
    code: "RF880007",
    quantity: 1,
    units_charged: 1,
    status: "refunded",
    refund_state: "done",
  },
  {
    ...base,
    ...photo,
    id: "o-can",
    code: "CN990008",
    quantity: 3,
    units_charged: 3,
    status: "cancelled",
    refund_state: "pending",
  },
];

let browser;
async function newPage(width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname.replace(/^.*\/workspaces\/tenant-fixture/, "");
    if (p === "/media-orders/config") return route.fulfill(ok(cfg));
    if (p === "/wallet")
      return route.fulfill(ok({ photo_units: { remaining: 12 }, video_units: { remaining: 3 } }));
    if (p === "/media-orders" && route.request().method() === "GET")
      return route.fulfill(ok({ orders, limit: 25, offset: 0, has_more: false }));
    const m = /^\/media-orders\/([^/]+)$/.exec(p);
    const found = m && orders.find((o) => o.id === m[1]);
    if (found) return route.fulfill(ok(found));
    if (p === "/media-orders/uploads")
      return route.fulfill(
        ok(
          {
            file_id: "f-" + Math.random(),
            upload_url: "https://upload.test/x",
            method: "PUT",
            headers: {},
          },
          201,
        ),
      );
    return route.fulfill({
      status: 404,
      json: { success: false, error: { code: "NOT_FOUND", message: "x" } },
    });
  });
  await page.route("https://upload.test/**", (r) => r.fulfill({ status: 200, body: "" }));
  await page.goto(origin + "/tools/fixtures/media-orders.html", { waitUntil: "networkidle" });
  if (process.env.MO_THEME)
    await page.evaluate(
      (t) => document.documentElement.setAttribute("data-theme", t),
      process.env.MO_THEME,
    );
  return { page, errors };
}

// Layout rules: no sideways scroll, and every control the customer taps is at least 44px tall.
async function checkLayout(page, where) {
  const bad = await page.evaluate(() => {
    const out = [];
    if (document.documentElement.scrollWidth > innerWidth) out.push("horizontal overflow");
    for (const el of document.querySelectorAll(
      ".media-orders button, .media-orders summary, .media-orders [role=tab]",
    )) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height && r.height < 43.5)
        out.push(
          `${el.tagName} "${(el.textContent || "").trim().slice(0, 30)}" h=${Math.round(r.height)}`,
        );
    }
    return out;
  });
  assert.deepEqual(bad, [], `${where}: ${bad.join("; ")}`);
}

(async () => {
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({ headless: true });
    mkdirSync(path.dirname(prefix + "x"), { recursive: true });
    const soft = process.env.MO_SOFT === "1"; // before-shots: do not fail on layout asserts
    for (const width of [390, 1280]) {
      const { page, errors } = await newPage(width);
      const shot = (name) =>
        page.screenshot({ path: `${prefix}${name}-${width}.png`, fullPage: true });
      const check = async (where) => {
        try {
          await checkLayout(page, where);
        } catch (e) {
          if (!soft) throw e;
          console.log("LAYOUT", e.message);
        }
      };
      await page.getByRole("tab", { name: "Đơn của tôi" }).click();
      await page.getByRole("button", { name: /NEW0001/ }).waitFor();
      await check(`list ${width}`);
      await shot("list");
      for (const [id, name] of [
        ["AB12CD34", "detail-photo-delivered"],
        ["VD440005", "detail-video-delivered"],
        ["ZZ990003", "detail-needs-info"],
        ["VID0002", "detail-video-progress"],
        ["NEW0001", "detail-new"],
        ["RD770006", "detail-redo"],
        ["CN990008", "detail-cancelled"],
      ]) {
        await page.getByRole("button", { name: new RegExp(id) }).click();
        await page.getByRole("button", { name: "Quay lại danh sách" }).waitFor();
        await page.waitForTimeout(300);
        await check(`${name} ${width}`);
        await shot(name);
        await page.getByRole("button", { name: "Quay lại danh sách" }).click();
      }
      await page.getByRole("button", { name: /AB12CD34/ }).click();
      await page.getByRole("button", { name: "Yêu cầu sửa lỗi", exact: true }).click();
      await page.getByRole("button", { name: "Gửi yêu cầu sửa lỗi" }).waitFor();
      await check(`fix form ${width}`);
      await shot("detail-fix-form");
      // Upload area: HEIC (blocked), 600px (soft warning), 100px (blocked), long name, fine.
      await page.getByRole("tab", { name: "Đặt ảnh" }).click();
      await page.getByLabel(/Ảnh sản phẩm \(tối đa/).setInputFiles([
        { name: "IMG_1398.HEIC", mimeType: "image/heic", buffer: png(10, 10) },
        { name: "nho-600.png", mimeType: "image/png", buffer: png(600, 600) },
        { name: "anh-rat-nho.png", mimeType: "image/png", buffer: png(100, 100) },
        {
          name: "san-pham-chuan-1200-ten-file-rat-dai-de-kiem-tra-xuong-dong.png",
          mimeType: "image/png",
          buffer: png(1200, 1200),
        },
      ]);
      await page.getByText(/Chưa hỗ trợ ảnh HEIC/).waitFor();
      await page.getByText(/Ảnh khá nhỏ/).waitFor();
      await page.waitForTimeout(600);
      await check(`upload ${width}`);
      await shot("upload");
      assert.ok(!/credit/i.test(await page.locator("body").innerText()));
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`PASS visual media-orders ${width}`);
    }
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  console.error(log);
  process.exitCode = 1;
});
