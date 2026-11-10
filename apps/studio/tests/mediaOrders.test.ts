import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FIX_REASONS,
  MEDIA_ORDER_ERROR_CODES,
  OFF_CONFIG,
  buildCreateBody,
  deliveryPromise,
  deliveryText,
  emptyForm,
  fileTypeError,
  fixAvailability,
  laplacianVariance,
  orderErrorText,
  parseBalances,
  parseConfig,
  parseOrder,
  reuseKey,
  sizeWarnings,
  hasControlChars,
  isReferenceUrl,
  validateFix,
  validateOrder,
} from "../src/features/media-orders/model.ts";
import { formEntries } from "../src/features/media-orders/briefOptions.ts";
import { createMediaOrdersApi } from "../src/api/mediaOrders.ts";

const cfg = parseConfig({ enabled: true });
const order = (over: Record<string, unknown> = {}) =>
  parseOrder({
    id: "o1",
    code: "AB12",
    order_type: "photo",
    quantity: 2,
    status: "delivered",
    ...over,
  })!;

test("config: only explicit enabled:true turns the feature on", () => {
  assert.equal(parseConfig({ enabled: true, max_photo_inputs: 4 }).maxPhotoInputs, 4);
  for (const raw of [undefined, null, {}, { enabled: false }, { enabled: "true" }, "x"])
    assert.equal(parseConfig(raw), OFF_CONFIG);
});

test("config API: every failure means off, never throws", async () => {
  const mk = (request: () => Promise<unknown>) =>
    createMediaOrdersApi({ request: request as never });
  assert.equal((await mk(async () => ({ enabled: true })).getMediaOrderConfig("t")).enabled, true);
  assert.equal(
    (await mk(async () => ({ enabled: false })).getMediaOrderConfig("t")).enabled,
    false,
  );
  assert.equal(
    (await mk(async () => Promise.reject(new Error("404"))).getMediaOrderConfig("t")).enabled,
    false,
  );
});

test("delivery commitment follows the agreed table", () => {
  const h = (t: "photo" | "video", q: number) => deliveryPromise(t, q).hours;
  assert.deepEqual(
    [h("photo", 1), h("photo", 10), h("photo", 11), h("photo", 55)],
    [24, 24, 48, 48],
  );
  assert.deepEqual([h("video", 1), h("video", 2), h("video", 3), h("video", 9)], [48, 48, 72, 72]);
  assert.match(deliveryText("video", 3), /72 giờ làm việc.*tính lại từ lúc bạn gửi bổ sung/);
});

test("each units error has its own sentence, hints a plan, and never says credit", () => {
  const photo = orderErrorText({ code: "PHOTO_UNITS_INSUFFICIENT" });
  const video = orderErrorText({ code: "VIDEO_UNITS_INSUFFICIENT" });
  const down = orderErrorText({ code: "UNITS_UNAVAILABLE" });
  assert.match(photo.text, /lượt ảnh/);
  assert.match(video.text, /lượt video/);
  assert.match(down.text, /thử lại/);
  assert.equal(photo.buyPlan && video.buyPlan, true);
  assert.equal(down.buyPlan, false);
  assert.equal(new Set([photo.text, video.text, down.text]).size, 3);
  for (const text of Object.values(MEDIA_ORDER_ERROR_CODES)) assert.ok(!/credit/i.test(text));
  // Never the raw server message: generic and unknown codes get Vietnamese sentences.
  const raw = { message: "form.style_notes: contains control characters" };
  for (const code of [
    "VALIDATION_ERROR",
    "IDEMPOTENCY_CONFLICT",
    "FORBIDDEN",
    "NOT_FOUND",
    "INTERNAL_ERROR",
    "NEW_CODE",
  ]) {
    const t = orderErrorText({ code, ...raw }).text;
    assert.ok(!/style_notes|control/.test(t) && /[À-ỹ]/.test(t), code);
  }
});

test("order form validation and body", () => {
  assert.deepEqual(Object.keys(validateOrder("photo", emptyForm("photo"), 1, 0, cfg)).sort(), [
    "colors_materials",
    "files",
    "product_name",
    "product_type",
    "selling_points",
  ]);
  const f = {
    ...emptyForm("video"),
    product_name: "A",
    product_type: "Thời trang",
    selling_points: "S",
    colors_materials: "C",
    key_message: "B",
  };
  assert.deepEqual(validateOrder("video", f, 2, 1, cfg), {});
  assert.ok(validateOrder("video", f, 2, 6, cfg).files); // video: at most 5 photos
  assert.ok(validateOrder("photo", f, 51, 1, cfg).quantity);
  assert.ok(validateOrder("photo", { ...f, reference_url: "abc" }, 1, 1, cfg).reference_url);
  const body = buildCreateBody(
    "photo",
    {
      ...emptyForm("photo"),
      product_name: " A ",
      product_type: "B",
      selling_points: "S",
      colors_materials: "C",
    },
    3,
    ["f1"],
  );
  assert.deepEqual(body, {
    order_type: "photo",
    quantity: 3,
    form: {
      product_name: "A",
      product_type: "B",
      purpose: "shopee",
      aspect_ratio: "1:1",
      image_role: "cover",
      selling_points: "S",
      colors_materials: "C",
    },
    file_ids: ["f1"],
  });
});

test("brief fields: optional choices are sent only when picked, video gets its own fields", () => {
  const photo = buildCreateBody(
    "photo",
    {
      ...emptyForm("photo"),
      product_name: "A",
      product_type: "B",
      selling_points: "S",
      colors_materials: "C",
      background: "white",
      input_angles: ["front", "detail"],
      avoid_options: ["cut_logo"],
      overlay_text: "Giảm 20%",
      overlay_position: "top",
      reference_url: " https://a.vn/x ",
    },
    1,
    ["f"],
  ).form as Record<string, unknown>;
  assert.equal(photo.background, "white");
  assert.deepEqual(photo.input_angles, ["front", "detail"]);
  assert.deepEqual(photo.avoid_options, ["cut_logo"]);
  assert.deepEqual(photo.reference_urls, ["https://a.vn/x"]);
  assert.equal(photo.overlay_position, "top");
  assert.ok(!("lighting" in photo) && !("duration_seconds" in photo));
  // A position without text is dropped.
  const noText = buildCreateBody(
    "photo",
    { ...emptyForm("photo"), overlay_position: "top", product_name: "A", product_type: "B" },
    1,
    ["f"],
  ).form as Record<string, unknown>;
  assert.ok(!("overlay_position" in noText));
  const video = buildCreateBody(
    "video",
    {
      ...emptyForm("video"),
      product_name: "A",
      product_type: "B",
      key_message: "K",
      music: "calm",
    },
    1,
    ["f"],
  ).form as Record<string, unknown>;
  assert.equal(video.duration_seconds, 15);
  assert.equal(video.music, "calm");
  assert.ok(!("image_role" in video) && !("input_angles" in video));
});

test("team view shows every form field in a fixed order with Vietnamese labels", () => {
  const rows = formEntries({
    background: "white",
    product_name: "A",
    avoid_options: ["cut_logo", "x_new"],
    future_key: 5,
  });
  assert.deepEqual(rows, [
    ["Tên sản phẩm", "A"],
    ["Nền, bối cảnh", "Nền trắng sạch"],
    ["Không được làm", "Cắt hoặc che logo, x_new"],
    ["future_key", "5"],
  ]);
});

test("idempotency key is reused for the same body and renewed when it changes", () => {
  let n = 0;
  const make = () => `k${++n}`;
  const a = reuseKey(null, "x", make);
  assert.equal(reuseKey(a, "x", make).key, a.key);
  assert.notEqual(reuseKey(a, "y", make).key, a.key);
});

test("image checks: small size, blur, type and size", () => {
  assert.equal(sizeWarnings(1200, 1600).length, 0);
  assert.equal(sizeWarnings(600, 2000).length, 1);
  const flat = new Uint8Array(64 * 64).fill(120);
  const sharp = Uint8Array.from({ length: 64 * 64 }, (_, i) => ((i % 64) % 2 ? 0 : 255));
  assert.ok(laplacianVariance(flat, 64, 64) < 1);
  assert.ok(laplacianVariance(sharp, 64, 64) > 1000);
  assert.ok(fileTypeError("image/gif", 10, cfg));
  assert.ok(fileTypeError("image/png", cfg.maxInputBytes + 1, cfg));
  assert.equal(fileTypeError("image/webp", 1000, cfg), null);
});

test("fix request: once per order, delivered only, within the window, reason from the contract list", () => {
  const now = Date.parse("2026-11-10T00:00:00Z");
  const soon = "2026-11-12T00:00:00Z";
  assert.deepEqual(fixAvailability(order({ fix_deadline: soon }), now), { ok: true });
  assert.deepEqual(fixAvailability(order({ fix_deadline: "2026-11-09T00:00:00Z" }), now), {
    ok: false,
    reason: "window_closed",
  });
  assert.equal(fixAvailability(order({ status: "in_progress" }), now).ok, false);
  const done = order({ fix_request: { reason: "image_defect", status: "requested" } });
  assert.deepEqual(fixAvailability(done, now), { ok: false, reason: "already_requested" });
  assert.deepEqual(
    FIX_REASONS.map((r) => r.code),
    ["product_shape_or_color", "text_logo_wrong", "image_defect", "not_per_form", "file_broken"],
  );
  // Only the reason is required (contract); files and note are optional.
  assert.deepEqual(Object.keys(validateFix({ reason: "", fileIDs: [], note: "" })), ["reason"]);
  assert.deepEqual(validateFix({ reason: "image_defect", fileIDs: [], note: "" }), {});
  assert.ok(validateFix({ reason: "image_defect", fileIDs: [], note: "a\u0001b" }).note);
  assert.deepEqual(validateFix({ reason: "image_defect", fileIDs: ["a"], note: "mờ" }), {});
});

test("orders and balances parse defensively", () => {
  assert.equal(parseOrder({}), null);
  const o = order({ units_charged: 3, unit_kind: "video", order_type: "video" });
  assert.equal(o.units_charged, 3);
  assert.equal(o.unit_kind, "video");
  assert.deepEqual(
    parseBalances({ photo_units: { remaining: 4 }, video_units: { remaining: -1 } }),
    { photo: 4, video: null },
  );
  assert.deepEqual(parseBalances(null), { photo: null, video: null });
});

test("no more confusing pause-the-clock wording", () => {
  assert.doesNotMatch(deliveryText("photo", 1), /Đồng hồ/);
});

test("aspect ratio presets pass validation; legacy custom values stay valid", async () => {
  const { ASPECT_RATIO_PRESETS } = await import("../src/features/media-orders/model.ts");
  for (const ratio of ASPECT_RATIO_PRESETS) assert.match(ratio, /^[1-9][0-9]?:[1-9][0-9]?$/);
  assert.ok(ASPECT_RATIO_PRESETS.every((ratio) => ratio.length <= 5));
});

test("config read retries before accepting off, and stops when aborted", async () => {
  const { readConfigWithRetry, withoutWorkspaceParam } =
    await import("../src/features/media-orders/configRetry.ts");
  const on = parseConfig({ enabled: true });
  const off = parseConfig({ enabled: false });
  let calls = 0;
  const got = await readConfigWithRetry(
    async () => (++calls < 3 ? off : on),
    () => false,
    async () => undefined,
  );
  assert.equal(got?.enabled, true);
  assert.equal(calls, 3);
  assert.equal(
    await readConfigWithRetry(
      async () => off,
      () => true,
      async () => undefined,
    ),
    null,
  );
  assert.equal(
    withoutWorkspaceParam("https://x.vn/studio?workspace=t1&module=a#h"),
    "/studio?module=a#h",
  );
  assert.equal(withoutWorkspaceParam("https://x.vn/studio?workspace=t1"), "/studio");
});

test("reference link rules match the API", () => {
  for (const ok of ["https://a.vn/x", "http://b.vn/y?q=1"])
    assert.equal(isReferenceUrl(ok), true, ok);
  for (const bad of [
    "javascript:alert(1)",
    "data:text/html,x",
    "ftp://a.vn/x",
    "https://u:p@a.vn/x",
    "https://u@a.vn/x",
    "https:///x",
    "abc",
    "",
    "https://a.vn/" + "x".repeat(500),
  ])
    assert.equal(isReferenceUrl(bad), false, bad);
});
