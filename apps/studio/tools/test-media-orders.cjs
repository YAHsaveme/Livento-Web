const assert = require("node:assert/strict");
const path = require("node:path");
const { mkdirSync } = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46231";
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46231",
    "--strictPort",
  ],
  { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "";
let browser;
server.stdout.on("data", (d) => (log += d));
server.stderr.on("data", (d) => (log += d));

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
// Solid-colour PNG of any size (zlib + crc32), for the 500px / 1000px photo checks.
function png(w, h) {
  const zlib = require("node:zlib");
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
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
const fail = (status, code) => ({
  status,
  json: { success: false, error: { code, message: "English server text" } },
});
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
const delivered = {
  id: "o-1",
  code: "AB12CD34",
  order_type: "photo",
  quantity: 2,
  units_charged: 2,
  unit_kind: "photo",
  status: "delivered",
  form: {},
  fix_deadline: new Date(Date.now() + 5 * 86400000).toISOString(),
  files_expire_at: new Date(Date.now() + 25 * 86400000).toISOString(),
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  files: [
    {
      id: "r-1",
      role: "result",
      file_name: "ket-qua-1.png",
      content_type: "image/png",
      size_bytes: 10,
      status: "ready",
      created_at: "",
    },
    {
      id: "r-2",
      role: "result",
      file_name: "ket-qua-2.png",
      content_type: "image/png",
      size_bytes: 10,
      status: "ready",
      created_at: "",
    },
  ],
  history: [],
};

const needsInfo = {
  ...delivered,
  id: "o-2",
  code: "ZZ99",
  quantity: 1,
  units_charged: 1,
  status: "needs_info",
  info_request: "Cần ảnh mặt sau của sản phẩm",
  fix_deadline: null,
  files: [],
};

async function newPage(width, state) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("https://upload.test/**", (r) => r.fulfill({ status: 200, body: "" }));
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const p = url.pathname.replace(/^.*\/workspaces\/tenant-fixture/, "");
    const m = request.method();
    state.calls.push(`${m} ${p}`);
    if (p === "/media-orders/config") return route.fulfill(state.config());
    if (p === "/wallet")
      return route.fulfill(ok({ photo_units: { remaining: 3 }, video_units: { remaining: 0 } }));
    if (p === "/media-orders/uploads")
      return route.fulfill(
        ok(
          {
            file_id: "f-" + state.calls.length,
            upload_url: "https://upload.test/x",
            method: "PUT",
            headers: { "Content-Type": "image/png" },
          },
          201,
        ),
      );
    if (p === "/media-orders" && m === "POST") {
      state.posts.push({
        key: request.headers()["idempotency-key"],
        body: JSON.parse(request.postData()),
      });
      return route.fulfill(state.create());
    }
    if (p === "/media-orders" && m === "GET")
      return route.fulfill(ok({ orders: state.orders, limit: 25, offset: 0, has_more: false }));
    if (p === "/media-orders/o-1" && m === "GET") return route.fulfill(ok(state.orders[0]));
    if (p === "/media-orders/o-1/fix-request") {
      state.fix = JSON.parse(request.postData());
      state.orders[0] = {
        ...delivered,
        fix_request: { reason: state.fix.reason, status: "requested", created_at: "" },
      };
      return route.fulfill(ok(state.orders[0]));
    }
    if (p === "/media-orders/o-2" && m === "GET") return route.fulfill(ok(needsInfo));
    if (p === "/media-orders/o-2/reply") {
      state.replies.push(JSON.parse(request.postData()));
      if (state.replyFail) return route.fulfill(fail(409, "ORDER_STATE_CONFLICT"));
      return route.fulfill(ok({ ...needsInfo, status: "in_progress", info_request: null }));
    }
    return route.fulfill(fail(404, "NOT_FOUND"));
  });
  await page.goto(origin + "/tools/fixtures/media-orders.html", { waitUntil: "networkidle" });
  if (process.env.MO_THEME)
    await page.evaluate(
      (t) => document.documentElement.setAttribute("data-theme", t),
      process.env.MO_THEME,
    );
  return { page, errors };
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

    // 1. API switched off or missing: entry point hidden, no page error, no mention of the feature.
    for (const config of [
      () => ok({ enabled: false }),
      () => fail(404, "MEDIA_ORDERS_DISABLED"),
      () => fail(500, "INTERNAL_ERROR"),
    ]) {
      const { page, errors } = await newPage(390, {
        calls: [],
        posts: [],
        orders: [],
        config,
        create: () => fail(404, "MEDIA_ORDERS_DISABLED"),
      });
      await page.getByTestId("entry-hidden").waitFor();
      assert.equal(await page.getByRole("tablist").count(), 0);
      assert.deepEqual(errors, []);
      await page.close();
    }

    {
      const { page, errors } = await newPage(390, {
        calls: [],
        posts: [],
        orders: [],
        config: () => ok({ ...cfg, form_version: undefined }),
        create: () => fail(404, "NOT_FOUND"),
      });
      await page.getByRole("tab", { name: "Đặt ảnh" }).waitFor();
      await page.getByText("Tính năng đang được cập nhật, vui lòng thử lại sau ít phút.").waitFor();
      assert.equal(await page.getByRole("button", { name: "Tiếp tục" }).count(), 0);
      assert.deepEqual(errors, []);
      await page.close();
      console.log(
        "PASS media-orders: old API (no form_version) shows the update notice, no v2 form",
      );
    }

    for (const width of [390, 1280]) {
      const state = {
        calls: [],
        posts: [],
        orders: [delivered, needsInfo],
        replies: [],
        replyFail: true,
        config: () => ok(cfg),
        create: () => fail(409, "PHOTO_UNITS_INSUFFICIENT"),
      };
      const { page, errors } = await newPage(width, state);
      await page.getByRole("tab", { name: "Đặt ảnh" }).waitFor();
      await page.getByText("Lượt ảnh còn lại:").waitFor();
      assert.ok((await page.locator(".media-orders__balances").innerText()).includes("3"));
      const shot = async (name) => {
        // MO_SHOT_PREFIX: write review screenshots elsewhere (e.g. form-v2-polish-dark-)
        const prefix = process.env.MO_SHOT_PREFIX;
        mkdirSync(path.join(cwd, "test-results/media-orders"), { recursive: true });
        await page.screenshot({
          path: prefix
            ? `${prefix}${name}-${width}.png`
            : path.join(cwd, `test-results/media-orders/form-v2-${name}-${width}.png`),
          fullPage: true,
        });
      };
      const next = () => page.getByRole("button", { name: "Tiếp tục" }).click();
      // step 1: required fields are checked before moving on
      await next();
      await page.getByText("Hãy nhập tên sản phẩm.").waitFor();
      await page.getByLabel("Tên sản phẩm").fill("Serum dưỡng ẩm");
      await page.getByLabel("Ngành hàng").selectOption("Mỹ phẩm, làm đẹp");
      await page.getByLabel(/Điểm bán chính/).fill("Cấp ẩm 24 giờ");
      await page.getByLabel(/Màu sắc và chất liệu thật/).fill("Chai thủy tinh trắng");
      // fashion-only presentation types stay hidden for other categories
      assert.equal(await page.getByText("Mannequin (ma-nơ-canh)").count(), 0);
      await page.getByLabel("Ngành hàng").selectOption("Thời trang");
      await page.getByText("Mannequin (ma-nơ-canh)").waitFor();
      await next();
      await page.getByText("Hãy chọn cách thể hiện sản phẩm thời trang.").waitFor();
      await page.getByRole("radio", { name: /Trải phẳng/ }).check();
      // a tiny photo is refused (side < 500px); a 600px photo uploads with a soft warning
      await page
        .getByLabel(/Ảnh sản phẩm \(tối đa/)
        .setInputFiles({ name: "tiny.png", mimeType: "image/png", buffer: PNG });
      await page.getByText(/Ảnh quá nhỏ/).waitFor();
      await page.getByRole("button", { name: "Bỏ file lỗi" }).click();
      await page.getByLabel(/Ảnh sản phẩm \(tối đa/).setInputFiles({
        name: "a.png",
        mimeType: "image/png",
        buffer: png(600, 600),
      });
      await page.getByText(/^Đã tải lên$/).waitFor();
      await page.getByText(/Ảnh khá nhỏ/).waitFor();
      // HEIC: a clear sentence, nothing is uploaded
      await page
        .getByLabel(/Ảnh sản phẩm \(tối đa/)
        .setInputFiles({ name: "b.heic", mimeType: "image/heic", buffer: PNG });
      await page.getByText(/Chưa hỗ trợ ảnh HEIC/).waitFor();
      await shot("step1");
      await next();
      assert.equal(await page.getByText(/Chưa hỗ trợ ảnh HEIC/).count(), 1); // still there: failed file blocks
      await page.getByText(/Đơn sẽ không được gửi khi còn file lỗi/).waitFor();
      await page.getByRole("button", { name: "Bỏ file lỗi" }).click();
      await next();
      // step 2: ratio auto-filled, change purpose, stepper, mixed allocation
      await page.getByText("Tỉ lệ khung:").waitFor();
      assert.ok((await page.locator(".media-orders__ratio").innerText()).includes("1:1"));
      assert.equal(await page.getByText("Định dạng đăng").count(), 0); // hidden for Shopee
      await page.getByLabel("Đăng ở đâu").selectOption("facebook");
      await page.getByText("Định dạng đăng").waitFor();
      assert.ok((await page.locator(".media-orders__ratio").innerText()).includes("4:5"));
      await page.getByRole("radio", { name: /Story, Reels/ }).check();
      assert.ok((await page.locator(".media-orders__ratio").innerText()).includes("9:16"));
      await page.getByLabel("Đăng ở đâu").selectOption("shopee");
      assert.ok((await page.locator(".media-orders__ratio").innerText()).includes("1:1"));
      assert.equal(await page.getByText(/Mỗi lượt là một phiên bản khác nhau/).count(), 0);
      await page.getByRole("button", { name: "Tăng Số ảnh cần làm" }).click();
      await page.getByText(/Mỗi lượt là một phiên bản khác nhau/).waitFor();
      await page.getByLabel("Loại ảnh cần").selectOption("mixed");
      await page.getByText("Số ảnh theo từng loại").first().waitFor();
      await page.getByRole("button", { name: "Tăng Số ảnh cần làm" }).click(); // 3 -> even split 1/1/1
      await page.getByText("Phong cách", { exact: false }).first().waitFor();
      await page.getByText("Trắng sạch").waitFor();
      await shot("step2");
      if (process.env.MO_SHOT_PREFIX && width === 390) {
        // sticky Quay lại / Tiếp tục bar as the customer sees it (viewport, not full page)
        await page.evaluate(() => window.scrollTo(0, 400));
        await page.screenshot({ path: `${process.env.MO_SHOT_PREFIX}step2-sticky-${width}.png` });
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      await page.getByText("Tùy chọn thêm").click();
      await page.getByLabel(/Chữ chèn lên hình/).fill("Giảm 20%");
      await page.getByText("Vị trí chữ").waitFor();
      await shot("step2-more");
      await next();
      // step 3: summary, units from the config, risk note, rights checkbox
      await page.getByText("Đơn này trừ 3 lượt ảnh").waitFor();
      await page.getByText("Bạn còn 3 lượt ảnh.").waitFor();
      await page.getByText(/Chữ chèn sẽ giữ đúng từng chữ/).waitFor();
      await shot("step3");
      await page.getByRole("button", { name: "Xác nhận và đặt đơn" }).click();
      await page.getByText("Hãy xác nhận quyền sử dụng để gửi đơn.").waitFor();
      assert.equal(state.posts.length, 0);
      await page.getByLabel(/Tôi có quyền sử dụng ảnh/).check();
      // PHOTO_UNITS_INSUFFICIENT from the server (stale balance): its own sentence + buy-plan link
      await page.getByRole("button", { name: "Xác nhận và đặt đơn" }).click();
      await page.getByText(/Bạn không còn đủ lượt ảnh cho đơn này/).waitFor();
      assert.ok(await page.getByRole("link", { name: "Mua thêm gói" }).count());
      assert.equal(await page.getByText("English server text").count(), 0);
      // retry of the same body reuses the idempotency key; success goes to the order
      state.create = () => ok({ ...delivered, id: "o-1", status: "new", files: [] }, 201);
      await page.getByRole("button", { name: "Xác nhận và đặt đơn" }).click();
      await page.getByText(/Đã đặt đơn AB12CD34/).waitFor();
      assert.equal(state.posts.length, 2);
      assert.equal(state.posts[0].key, state.posts[1].key);
      assert.equal(state.posts[0].body.quantity, 3);
      assert.equal(state.posts[0].body.order_type, "photo");
      assert.equal(state.posts[0].body.file_ids.length, 1);
      const sent = state.posts[0].body.form;
      assert.equal(sent.form_version, 2);
      assert.equal(sent.rights_confirmed, true);
      assert.equal(sent.presentation_type, "flat_lay");
      assert.equal(sent.aspect_ratio, "1:1");
      assert.equal(sent.overlay_text, "Giảm 20%");
      assert.deepEqual(sent.mix_allocation, { cover: 1, detail: 1, lifestyle: 1 });
      assert.ok(!("key_message" in sent) && !("must_keep_notes" in sent));
      // detail of a delivered order: results, commitment, one fix request
      state.orders = [delivered, needsInfo];
      // a new order opens its own detail; go back to the list and open it again
      await page.getByRole("button", { name: "Quay lại danh sách" }).click();
      await page.getByRole("button", { name: /AB12CD34/ }).click();
      await page.getByText(/Cam kết giao trong 24 giờ làm việc/).waitFor();
      await page.getByText("ket-qua-1.png").first().waitFor();
      await page.getByRole("button", { name: "Yêu cầu sửa lỗi", exact: true }).click();
      await page.getByRole("button", { name: "Gửi yêu cầu sửa lỗi" }).click();
      await page.getByText("Hãy chọn lý do sửa lỗi.").waitFor();
      await page.getByLabel("Chữ hoặc logo trên sản phẩm bị sai").check();
      await page.getByLabel("ket-qua-2.png").check();
      await page.getByLabel("Mô tả lỗi").fill("Logo bị sai chữ");
      await page.getByRole("button", { name: "Gửi yêu cầu sửa lỗi" }).click();
      await page.getByText("Đã gửi yêu cầu sửa lỗi.", { exact: true }).waitFor();
      assert.deepEqual(state.fix, {
        reason: "text_logo_wrong",
        file_ids: ["r-2"],
        note: "Logo bị sai chữ",
      });
      assert.equal(
        await page.getByRole("button", { name: "Yêu cầu sửa lỗi", exact: true }).count(),
        0,
      );
      // needs_info reply: text is kept when the API refuses, cleared only after success; extra photo is sent
      await page.getByRole("button", { name: "Quay lại danh sách" }).click();
      await page.getByRole("button", { name: /ZZ99/ }).click();
      await page.getByLabel("Câu trả lời").fill("Đây là thông tin thêm");
      await page
        .getByLabel("Ảnh bổ sung (không bắt buộc)")
        .setInputFiles({ name: "c.png", mimeType: "image/png", buffer: png(600, 600) });
      await page.getByText(/^Đã tải lên$/).waitFor();
      await page.getByRole("button", { name: "Gửi câu trả lời" }).click();
      await page.getByRole("alert").waitFor();
      assert.equal(await page.getByLabel("Câu trả lời").inputValue(), "Đây là thông tin thêm");
      state.replyFail = false;
      await page.getByRole("button", { name: "Gửi câu trả lời" }).click();
      await page.getByText(/Đã gửi câu trả lời/).waitFor();
      assert.equal(state.replies.length, 2);
      assert.equal(state.replies[1].file_ids.length, 1);
      // video: conditional audio fields, "Video 15 giây", no balance -> blocked with a buy-plan link
      await page.getByRole("tab", { name: "Đặt video" }).click();
      await page.getByLabel("Tên sản phẩm").fill("Ấm đun siêu tốc");
      await page.getByLabel("Ngành hàng").selectOption("Đồ gia dụng, nhà bếp");
      await page.getByLabel(/Điểm bán chính/).fill("Đun sôi nhanh, tự ngắt");
      await page.getByLabel(/Màu sắc và chất liệu thật/).fill("Inox bạc");
      await page
        .getByLabel(/Ảnh sản phẩm \(tối đa 5 ảnh\)/)
        .setInputFiles({ name: "v.png", mimeType: "image/png", buffer: png(700, 700) });
      await page.getByText(/^Đã tải lên$/).waitFor();
      await next();
      await page.getByText("Video 15 giây").waitFor();
      assert.equal(await page.getByText("Độ dài video").count(), 0);
      assert.equal(await page.locator("select:has(option[value=upbeat])").count(), 1);
      assert.equal(await page.locator("select:has(option[value=female_north])").count(), 0);
      await page.getByRole("radio", { name: /Trình diễn cách dùng/ }).check();
      await page.getByText(/Video trình diễn nên có video thật/).waitFor();
      await page
        .locator("select:has(option[value=voiceover_music])")
        .selectOption("voiceover_music");
      await page.locator("select:has(option[value=female_north])").selectOption("female_north");
      await page.getByRole("radio", { name: /Tôi tự viết lời thoại/ }).check();
      await page
        .getByLabel("Nội dung lời thoại")
        .fill("Ấm đun siêu tốc sôi chỉ sau 3 phút, tự ngắt an toàn.");
      await shot("video-step2");
      await next();
      await page.getByText("Đơn này trừ 1 lượt video").waitFor();
      await page.getByText("Bạn còn 0 lượt video. Chưa đủ lượt cho đơn này.").waitFor();
      await page.getByText(/Đội ngũ sẽ đọc đúng lời thoại bạn cung cấp/).waitFor();
      await page.getByText(/Video trình diễn cách dùng khó nhất/).waitFor();
      await page.getByText("Đội ngũ sẽ chọn nhạc phù hợp theo phong cách bạn chọn.").waitFor();
      assert.ok(await page.getByRole("link", { name: /Mua thêm gói có lượt video/ }).count());
      assert.equal(
        await page.getByRole("button", { name: "Xác nhận và đặt đơn" }).isDisabled(),
        true,
      );
      await shot("video-step3");
      // samples + terms frame
      await page.getByRole("tab", { name: "Ảnh mẫu và điều khoản" }).click();
      await page
        .getByText(/Đang cập nhật/)
        .first()
        .waitFor();
      const text = await page.locator("body").innerText();
      assert.ok(!/credit/i.test(text), "no 'credit' word in customer text");
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        "no horizontal overflow",
      );
      mkdirSync(path.join(cwd, "test-results/media-orders"), { recursive: true });
      await page.screenshot({
        path: path.join(cwd, `test-results/media-orders/${width}.png`),
        fullPage: true,
      });
      assert.deepEqual(errors, []);
      await page.close();
      console.log(
        `PASS media-orders ${width}: gate, upload warning, units error + same-key retry, detail, fix request, info, overflow`,
      );
    }
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  console.error(log);
  process.exitCode = 1;
});
