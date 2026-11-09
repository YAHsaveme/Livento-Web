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
const ok = (data, status = 200) => ({ status, json: { success: true, data } });
const fail = (status, code) => ({
  status,
  json: { success: false, error: { code, message: "English server text" } },
});
const cfg = {
  enabled: true,
  max_photo_quantity: 50,
  max_video_quantity: 50,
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
      // form + small-image warning (1x1 px)
      await page.getByLabel("Tên sản phẩm").fill("Serum dưỡng ẩm");
      await page.getByLabel("Loại sản phẩm").fill("Mỹ phẩm");
      await page
        .locator('input[type="file"]')
        .setInputFiles({ name: "a.png", mimeType: "image/png", buffer: PNG });
      await page.getByText("Đã tải lên").waitFor();
      await page.getByText(/Ảnh khá nhỏ/).waitFor();
      // a failed upload blocks the order until the customer drops or re-uploads it
      await page
        .locator('input[type="file"]')
        .setInputFiles({ name: "b.gif", mimeType: "image/gif", buffer: PNG });
      await page.getByText("Chỉ nhận ảnh JPG, PNG hoặc WebP.").waitFor();
      await page.getByRole("button", { name: "Xem lại và đặt đơn" }).click();
      await page.getByText(/Đơn sẽ không được gửi khi còn ảnh lỗi/).waitFor();
      assert.equal(await page.getByRole("button", { name: "Xác nhận đặt đơn" }).count(), 0);
      await page.getByRole("button", { name: "Bỏ ảnh lỗi" }).click();
      await page.getByLabel(/Số ảnh cần làm/).fill("5");
      await page.getByText("Đơn này sẽ trừ 5 lượt ảnh").waitFor();
      await page.getByText("Chưa đủ lượt cho đơn này.").waitFor();
      await page.getByRole("button", { name: "Xem lại và đặt đơn" }).click();
      await page.getByRole("button", { name: "Xác nhận đặt đơn" }).click();
      // PHOTO_UNITS_INSUFFICIENT: its own sentence + buy-plan link
      await page.getByText(/Bạn không còn đủ lượt ảnh cho đơn này/).waitFor();
      assert.ok(await page.getByRole("link", { name: "Mua thêm gói" }).count());
      assert.equal(await page.getByText("English server text").count(), 0);
      // retry of the same body reuses the idempotency key; success goes to the order
      state.create = () => ok({ ...delivered, id: "o-1", status: "new", files: [] }, 201);
      await page.getByRole("button", { name: "Xem lại và đặt đơn" }).click();
      await page.getByRole("button", { name: "Xác nhận đặt đơn" }).click();
      await page.getByText(/Đã đặt đơn AB12CD34/).waitFor();
      assert.equal(state.posts.length, 2);
      assert.equal(state.posts[0].key, state.posts[1].key);
      assert.equal(state.posts[0].body.quantity, 5);
      assert.equal(state.posts[0].body.order_type, "photo");
      assert.deepEqual(state.posts[0].body.file_ids.length, 1);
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
        .setInputFiles({ name: "c.png", mimeType: "image/png", buffer: PNG });
      await page.getByText("Đã tải lên").waitFor();
      await page.getByRole("button", { name: "Gửi câu trả lời" }).click();
      await page.getByRole("alert").waitFor();
      assert.equal(await page.getByLabel("Câu trả lời").inputValue(), "Đây là thông tin thêm");
      state.replyFail = false;
      await page.getByRole("button", { name: "Gửi câu trả lời" }).click();
      await page.getByText(/Đã gửi câu trả lời/).waitFor();
      assert.equal(state.replies.length, 2);
      assert.equal(state.replies[1].file_ids.length, 1);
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
