import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ASPECT_RATIO_PRESETS,
  FALLBACK_ASPECT_DEFAULTS,
  onlyServerOptions,
  MUSIC_NOTE,
  QUANTITY_NOTE,
  RIGHTS_TEXT,
  UPDATING_TEXT,
  applyPlacement,
  applyPurpose,
  aspectRatioError,
  buildCreateBody,
  cloneForm,
  emptyForm,
  evenSplit,
  fileTypeError,
  hasAlphaChannel,
  noFiles,
  parseConfig,
  placementsFor,
  presentationOptions,
  riskFlags,
  showMix,
  sideBlockError,
  softWarnings,
  stepOfField,
  stylePresetOf,
  unitsFor,
  validateOrder,
  type OrderForm,
  type OrderType,
} from "../src/features/media-orders/model.ts";
import {
  FIXED_RULES_TEXT,
  fileRoleLabel,
  formEntries,
  riskChips,
} from "../src/features/media-orders/briefOptions.ts";

const cfg = parseConfig({
  enabled: true,
  form_version: 2,
  max_photo_quantity: 10,
  max_video_quantity: 10,
});
const base = (type: OrderType, over: Partial<OrderForm> = {}): OrderForm => ({
  ...emptyForm(type),
  product_name: "Serum",
  product_type: "Mỹ phẩm, làm đẹp",
  selling_points: "Cấp ẩm 24 giờ",
  colors_materials: "Chai thủy tinh",
  ...over,
});
const files = (over: Partial<ReturnType<typeof noFiles>> = {}) => ({
  ...noFiles(),
  product: ["p1"],
  ...over,
});
const body = (t: OrderType, f: OrderForm, q = 1, fl = files()) =>
  buildCreateBody(t, f, q, fl, cfg).form as Record<string, unknown>;

test("config: form_version, fashion list, units and aspect defaults come from the server", () => {
  assert.equal(parseConfig({ enabled: true }).formVersion, 1); // old API: Web must not send v2
  assert.equal(cfg.formVersion, 2);
  const c = parseConfig({
    enabled: true,
    form_version: 2,
    fashion_categories: ["Thời trang", "Giày dép"],
    units_per_item: { photo: 2, video: 3 },
    aspect_defaults: {
      facebook: {
        photo: [{ placement: "story", aspect_ratio: "9:16" }],
        video: [{ placement: "feed", aspect_ratio: "bad" }],
      },
      web: { photo: [{ placement: "banner", aspect_ratio: "16:9" }] },
    },
  });
  assert.deepEqual(c.fashionCategories, ["Thời trang", "Giày dép"]);
  assert.equal(unitsFor("photo", 3, c), 6);
  assert.equal(unitsFor("video", 2, c), 6);
  assert.equal(unitsFor("photo", 3), 3); // no config: one unit per item
  assert.deepEqual(placementsFor(c, "photo", "facebook"), [
    { placement: "story", aspect_ratio: "9:16" },
  ]);
  assert.deepEqual(placementsFor(c, "photo", "web"), [
    { placement: "banner", aspect_ratio: "16:9" },
  ]);
  // A bad row from the server falls back to the built-in matrix.
  assert.deepEqual(placementsFor(c, "video", "facebook"), FALLBACK_ASPECT_DEFAULTS.video.facebook);
});

test("aspect matrix: purpose and placement drive the default ratio, custom ratio is kept", () => {
  const ratio = (type: OrderType, purpose: string, placement?: string) => {
    let f = applyPurpose(type, base(type), purpose, cfg);
    if (placement) f = applyPlacement(type, f, placement, cfg);
    return [f.placement, f.aspect_ratio];
  };
  assert.deepEqual(ratio("photo", "shopee"), ["listing", "1:1"]);
  assert.deepEqual(ratio("video", "tiktok"), ["listing", "9:16"]);
  assert.deepEqual(ratio("photo", "facebook"), ["feed", "4:5"]);
  assert.deepEqual(ratio("photo", "facebook", "story"), ["story", "9:16"]);
  assert.deepEqual(ratio("photo", "facebook", "banner"), ["banner", "16:9"]);
  assert.deepEqual(ratio("video", "ads"), ["feed", "4:5"]);
  assert.deepEqual(ratio("video", "web", "banner"), ["banner", "16:9"]);
  assert.deepEqual(ratio("photo", "other"), ["listing", "1:1"]);
  const custom = applyPurpose(
    "photo",
    { ...base("photo"), aspect_custom: true, aspect_ratio: "2:3" },
    "facebook",
    cfg,
  );
  assert.deepEqual([custom.placement, custom.aspect_ratio], ["feed", "2:3"]);
  for (const r of ASPECT_RATIO_PRESETS) assert.equal(aspectRatioError(r), null);
  assert.equal(aspectRatioError("1:3"), null);
  assert.equal(aspectRatioError("3:1"), null);
  assert.ok(aspectRatioError("1:4"));
  assert.ok(aspectRatioError("4:1"));
  assert.ok(aspectRatioError("abc"));
});

test("style preset default: marketplace photo cover -> white_clean, otherwise team_choice", () => {
  assert.equal(stylePresetOf("photo", base("photo")), "white_clean");
  assert.equal(stylePresetOf("photo", base("photo", { image_role: "lifestyle" })), "team_choice");
  assert.equal(stylePresetOf("photo", base("photo", { purpose: "facebook" })), "team_choice");
  assert.equal(stylePresetOf("video", base("video")), "team_choice");
  assert.equal(
    stylePresetOf("photo", base("photo", { style_preset: "luxury_dark" })),
    "luxury_dark",
  );
});

test("presentation: fashion gets three extra choices and must pick one", () => {
  const ids = (cat: string) => presentationOptions(cat, cfg).map((p) => p.code);
  assert.ok(!ids("Mỹ phẩm, làm đẹp").includes("mannequin"));
  assert.deepEqual(ids("Thời trang").slice(-3), ["mannequin", "flat_lay", "hanger"]);
  assert.ok(!ids("Thời trang").some((c) => c.includes("child")));
  const f = base("photo", { product_type: "Thời trang" });
  assert.ok(validateOrder("photo", f, 1, files().product.length, cfg).presentation_type);
  assert.equal(
    validateOrder("photo", { ...f, presentation_type: "flat_lay" }, 1, 1, cfg).presentation_type,
    undefined,
  );
  assert.ok(
    validateOrder("photo", base("photo", { presentation_type: "hanger" }), 1, 1, cfg)
      .presentation_type,
  );
});

test("validation: v2 minimums, mix rules, logo, script, cta, rights, primary file", () => {
  const v = (t: OrderType, f: OrderForm, q = 1, fl = files(), rights?: boolean) =>
    validateOrder(
      t,
      f,
      q,
      { fileCount: fl.product.length, files: fl, rightsConfirmed: rights },
      cfg,
    );
  assert.deepEqual(v("photo", base("photo")), {});
  assert.ok(v("photo", base("photo", { selling_points: "abcd" })).selling_points);
  assert.ok(v("photo", base("photo", { colors_materials: "a" })).colors_materials);
  assert.ok(v("photo", base("photo", { overlay_text: "x".repeat(121) })).overlay_text);
  assert.ok(v("photo", base("photo"), 11).quantity);
  assert.ok(v("photo", base("photo", { aspect_ratio: "1:5" })).aspect_ratio);
  // mixed: needs quantity >= 2, total = quantity, at least 2 kinds
  const mixed = (mix: OrderForm["mix"]) => base("photo", { image_role: "mixed", mix });
  assert.ok(v("photo", mixed({ cover: 1, detail: 0, lifestyle: 0 }), 1).mix);
  assert.ok(v("photo", mixed({ cover: 2, detail: 0, lifestyle: 0 }), 2).mix);
  assert.ok(v("photo", mixed({ cover: 1, detail: 1, lifestyle: 1 }), 2).mix);
  assert.deepEqual(v("photo", mixed({ cover: 1, detail: 1, lifestyle: 0 }), 2), {});
  assert.deepEqual(evenSplit(5), { cover: 2, detail: 2, lifestyle: 1 });
  assert.deepEqual(evenSplit(1), { cover: 1, detail: 0, lifestyle: 0 });
  // logo on needs a file
  assert.ok(v("photo", base("photo", { logo_on: true })).logo);
  assert.equal(
    v("photo", base("photo", { logo_on: true }), 1, files({ logo: "l1" })).logo,
    undefined,
  );
  // video script and cta
  const voice = base("video", { audio_mode: "voiceover_music", script_mode: "customer_provides" });
  assert.ok(v("video", voice).script_text);
  assert.equal(v("video", { ...voice, script_text: "x".repeat(20) }).script_text, undefined);
  assert.ok(v("video", { ...voice, script_text: "x".repeat(251) }).script_text);
  // hidden script is not validated
  assert.equal(
    v("video", base("video", { audio_mode: "music_only", script_mode: "customer_provides" }))
      .script_text,
    undefined,
  );
  assert.ok(v("video", base("video", { cta_type: "promo" })).cta);
  assert.equal(v("video", base("video", { cta_type: "buy_now" })).cta, undefined);
  // primary file must be one of the product files
  assert.ok(
    v("photo", base("photo", { primary_file_id: "zzz" }), 1, files({ product: ["a", "b"] }))
      .primary_file_id,
  );
  // rights are checked on the last step only
  assert.ok(v("photo", base("photo"), 1, files(), false).rights_confirmed);
  assert.equal(v("photo", base("photo"), 1, files(), true).rights_confirmed, undefined);
  assert.equal(v("photo", base("photo")).rights_confirmed, undefined);
  assert.deepEqual(
    ["product_name", "files", "rights_confirmed", "mix", "overlay_text"].map(stepOfField),
    [1, 1, 3, 2, 2],
  );
});

test("buildCreateBody v2: photo with defaults", () => {
  const b = buildCreateBody("photo", base("photo", { product_name: " Serum " }), 3, files(), cfg);
  assert.deepEqual(b, {
    order_type: "photo",
    quantity: 3,
    file_ids: ["p1"],
    form: {
      form_version: 2,
      rights_confirmed: true,
      product_name: "Serum",
      product_type: "Mỹ phẩm, làm đẹp",
      selling_points: "Cấp ẩm 24 giờ",
      colors_materials: "Chai thủy tinh",
      purpose: "shopee",
      placement: "listing",
      aspect_ratio: "1:1",
      style_preset: "white_clean",
      logo_mode: "keep_on_product",
      image_role: "cover",
    },
  });
});

test("buildCreateBody v2: hidden fields are dropped, never the v1 or server-owned keys", () => {
  const f = body(
    "photo",
    base("photo", {
      purpose: "facebook",
      placement: "story",
      aspect_ratio: "9:16",
      overlay_text: "Giảm 20%",
      overlay_position: "top",
      reference_url: " https://a.vn/x ",
      avoid_options: ["heavy_effects", "retouch_skin"],
      customer_notes: " cẩn thận logo ",
      image_role: "cover",
      mix: { cover: 1, detail: 1, lifestyle: 0 },
      primary_file_id: "p2",
      // video-only leftovers must not leak into a photo order
      video_type: "demo",
      audio_mode: "voiceover_only",
      script_text: "abc",
    }),
    2,
    files({ product: ["p1", "p2"], reference: ["r1"], minInputSidePx: 900.4 }),
  );
  assert.equal(f.placement, "story");
  assert.equal(f.overlay_position, "top");
  assert.deepEqual(f.reference_urls, ["https://a.vn/x"]);
  assert.deepEqual(f.reference_file_ids, ["r1"]);
  assert.equal(f.primary_file_id, "p2");
  assert.equal(f.min_input_side_px, 900);
  assert.equal(f.customer_notes, "cẩn thận logo");
  // retouch_skin needs a person or hands; presentation is empty here, so it is dropped
  assert.deepEqual(f.avoid_options, ["heavy_effects"]);
  for (const k of [
    "mix_allocation",
    "video_type",
    "audio_mode",
    "script_text",
    "duration_seconds",
    "key_message",
    "background",
    "lighting",
    "tone",
    "model_type",
    "must_keep_notes",
    "must_avoid_notes",
    "voiceover_or_text",
    "risk_flags",
    "logo_file_id",
  ])
    assert.ok(!(k in f), k);
  // overlay position goes away with the text; marketplace forces placement listing and hides it
  const g = body("photo", base("photo", { overlay_position: "top", placement: "banner" }));
  assert.ok(!("overlay_position" in g) && !("overlay_text" in g));
  assert.equal(g.placement, "listing");
  // retouch_skin kept when there is a person
  const h = body(
    "photo",
    base("photo", { presentation_type: "model_female", avoid_options: ["retouch_skin"] }),
  );
  assert.deepEqual(h.avoid_options, ["retouch_skin"]);
  // a fashion-only presentation is not sent for another category
  assert.ok(
    !("presentation_type" in body("photo", base("photo", { presentation_type: "hanger" }))),
  );
});

test("buildCreateBody v2: mixed allocation, logo, primary only with 2+ files", () => {
  const f = body(
    "photo",
    base("photo", {
      image_role: "mixed",
      mix: { cover: 2, detail: 1, lifestyle: 0 },
      logo_on: true,
      primary_file_id: "p1",
    }),
    3,
    files({ logo: "l1" }),
  );
  assert.deepEqual(f.mix_allocation, { cover: 2, detail: 1, lifestyle: 0 });
  assert.equal(f.logo_mode, "add_logo");
  assert.equal(f.logo_file_id, "l1");
  assert.ok(!("primary_file_id" in f)); // single image: server assigns it
  assert.equal(showMix("photo", base("photo", { image_role: "cover" })), false);
});

test("buildCreateBody v2: video conditions follow the audio mode", () => {
  const silent = body(
    "video",
    base("video", { audio_mode: "silent", music: "calm", voice: "male_north", script_text: "x" }),
  );
  assert.equal(silent.audio_mode, "silent");
  for (const k of [
    "music",
    "voice",
    "script_mode",
    "script_text",
    "subtitles",
    "cta",
    "duration_seconds",
    "image_role",
  ])
    assert.ok(!(k in silent), k);
  const music = body("video", base("video", { audio_mode: "music_only", music: "calm" }));
  assert.equal(music.music, "calm");
  assert.ok(!("voice" in music));
  const full = body(
    "video",
    base("video", {
      audio_mode: "voiceover_music",
      music: "upbeat",
      voice: "female_south",
      script_mode: "customer_provides",
      script_text: " Xin chào các bạn, đây là serum mới ",
      subtitles: "off",
      cta_type: "promo",
      cta: " Giảm 30% ",
      video_type: "demo",
    }),
    1,
    files({ referenceVideo: "v1" }),
  );
  assert.deepEqual(
    [
      full.music,
      full.voice,
      full.script_mode,
      full.subtitles,
      full.cta_type,
      full.cta,
      full.video_type,
      full.reference_video_file_id,
    ],
    ["upbeat", "female_south", "customer_provides", "off", "promo", "Giảm 30%", "demo", "v1"],
  );
  assert.equal(full.script_text, "Xin chào các bạn, đây là serum mới");
  const only = body("video", base("video", { audio_mode: "voiceover_only", music: "calm" }));
  assert.ok(
    !("music" in only) && only.voice === "team_choice" && only.script_mode === "team_writes",
  );
  // team_writes: no script text, cta_type without text: no cta
  const tw = body(
    "video",
    base("video", { audio_mode: "voiceover_only", script_text: "abc", cta: "zzz" }),
  );
  assert.ok(!("script_text" in tw) && !("cta" in tw));
});

test("risk flags: golden table from the contract (D7) plus single conditions", () => {
  const flags = (t: OrderType, f: OrderForm, fl = files()) => riskFlags(t, f, fl, cfg);
  // 1 video, demo, product_only
  assert.deepEqual(
    flags("video", base("video", { video_type: "demo", presentation_type: "product_only" })),
    ["demo_video"],
  );
  // 2 photo, fashion, model_female, 900px, overlay
  assert.deepEqual(
    flags(
      "photo",
      base("photo", {
        product_type: "Thời trang",
        presentation_type: "model_female",
        overlay_text: "Sale",
      }),
      files({ minInputSidePx: 900 }),
    ),
    ["overlay_text", "fashion_on_model", "low_res_input"],
  );
  // 3 video, add_logo + customer_provides
  assert.deepEqual(
    flags(
      "video",
      base("video", {
        logo_on: true,
        audio_mode: "voiceover_music",
        script_mode: "customer_provides",
      }),
    ),
    ["add_logo", "custom_script"],
  );
  assert.deepEqual(flags("photo", base("photo")), []);
  assert.deepEqual(flags("photo", base("photo"), files({ minInputSidePx: 1000 })), []);
  assert.deepEqual(flags("video", base("video"), files({ referenceVideo: "v" })), [
    "reference_video",
  ]);
  // a hidden script does not raise custom_script
  assert.deepEqual(
    flags("video", base("video", { audio_mode: "silent", script_mode: "customer_provides" })),
    [],
  );
  // the model on a non-fashion product is not "fashion_on_model"
  assert.deepEqual(flags("photo", base("photo", { presentation_type: "model_male" })), []);
  // soft warnings
  assert.equal(
    softWarnings("video", base("video", { video_type: "demo", presentation_type: "product_only" }))
      .length,
    1,
  );
  assert.equal(
    softWarnings("photo", base("photo", { image_role: "lifestyle", style_preset: "white_clean" }))
      .length,
    1,
  );
  assert.equal(softWarnings("photo", base("photo", { overlay_text: "x".repeat(41) })).length, 1);
  assert.equal(softWarnings("photo", base("photo")).length, 0);
});

test("admin labels: new keys in contract order, derived keys hidden on v2, v1 unchanged, unknown keys keep their code", () => {
  const rows = formEntries({
    form_version: 2,
    rights_confirmed: true,
    product_name: "Serum",
    presentation_type: "hanger",
    purpose: "facebook",
    placement: "story",
    mix_allocation: { cover: 2, detail: 1, lifestyle: 0 },
    style_preset: "warm_cozy",
    avoid_options: ["heavy_effects"],
    customer_notes: "Giữ logo",
    background: "indoor",
    key_message: "auto",
    primary_file_id: "x",
    risk_flags: ["add_logo"],
    brand_new_key: "hello",
  });
  assert.deepEqual(rows, [
    ["Phiên bản form", "2"],
    ["Khách đã xác nhận quyền sử dụng", "Có"],
    ["Tên sản phẩm", "Serum"],
    ["Cách thể hiện sản phẩm", "Treo móc"],
    ["Dùng đăng ở đâu", "Facebook/Instagram"],
    ["Định dạng đăng", "Story, Reels"],
    ["Số ảnh theo từng loại", "Ảnh bìa 2, Ảnh chi tiết 1"],
    ["Phong cách", "Ấm áp, ấm cúng"],
    ["Không được làm thêm", "Hiệu ứng nặng, lòe loẹt"],
    ["Lưu ý khác của khách", "Giữ logo"],
    ["brand_new_key", "hello"],
  ]);
  // v1: derived keys stay visible, exactly as before
  assert.deepEqual(formEntries({ product_name: "A", background: "white", key_message: "K" }), [
    ["Tên sản phẩm", "A"],
    ["Thông điệp chính", "K"],
    ["Nền, bối cảnh", "Nền trắng sạch"],
  ]);
  assert.deepEqual(riskChips({ risk_flags: ["add_logo", "demo_video", "future_flag"] }), [
    "Chèn logo",
    "Video trình diễn",
    "future_flag",
  ]);
  assert.deepEqual(riskChips({}), []);
  const form = {
    primary_file_id: "a",
    logo_file_id: "b",
    reference_file_ids: ["c"],
    reference_video_file_id: "d",
  };
  assert.deepEqual(
    ["a", "b", "c", "d", "e"].map((id) => fileRoleLabel(form, id)),
    ["Ảnh chuẩn màu", "Logo", "Ảnh mẫu", "Video tham khảo", "Ảnh sản phẩm"],
  );
  assert.match(FIXED_RULES_TEXT, /không cắt\/che logo/);
});

test("clone: copies the brief, drops files, rights and version; v1 maps shared fields", () => {
  const v2 = cloneForm({
    order_type: "photo",
    quantity: 4,
    form: {
      form_version: 2,
      product_name: "Serum",
      product_type: "Mỹ phẩm, làm đẹp",
      selling_points: "Cấp ẩm",
      colors_materials: "Chai trắng",
      purpose: "facebook",
      placement: "story",
      aspect_ratio: "9:16",
      style_preset: "warm_cozy",
      image_role: "mixed",
      mix_allocation: { cover: 2, detail: 1, lifestyle: 1 },
      logo_mode: "add_logo",
      logo_file_id: "L",
      primary_file_id: "P",
      reference_file_ids: ["R"],
      overlay_text: "Sale",
      customer_notes: "Giữ logo",
      avoid_options: ["heavy_effects", "wrong_color"],
      reference_urls: ["https://a.vn/x"],
      risk_flags: ["add_logo"],
      rights_confirmed: true,
      min_input_side_px: 900,
    },
  });
  assert.equal(v2.type, "photo");
  assert.equal(v2.quantity, 4);
  const f = v2.form;
  assert.deepEqual(
    [f.product_name, f.purpose, f.placement, f.aspect_ratio, f.style_preset, f.image_role],
    ["Serum", "facebook", "story", "9:16", "warm_cozy", "mixed"],
  );
  assert.deepEqual(f.mix, { cover: 2, detail: 1, lifestyle: 1 });
  assert.equal(f.logo_on, true);
  assert.equal(f.primary_file_id, "");
  assert.deepEqual(f.avoid_options, ["heavy_effects"]);
  assert.equal(f.reference_url, "https://a.vn/x");
  // the clone never carries a file id or rights into the new order
  const b = buildCreateBody("photo", f, 4, files({ logo: "" }), cfg);
  assert.ok(!JSON.stringify(b.form).match(/"(L|P|R)"/));
  assert.ok(validateOrder("photo", f, 4, { fileCount: 1, files: files() }, cfg).logo);
  // v1 order: banner role becomes cover; two old note boxes merge; old voice maps to a voiceover mode
  const v1 = cloneForm({
    order_type: "video",
    quantity: 1,
    form: {
      product_name: "Ấm",
      product_type: "Khác",
      purpose: "tiktok",
      aspect_ratio: "9:16",
      key_message: "Bền",
      must_keep_notes: "giữ chữ",
      must_avoid_notes: "không thêm",
      voice: "female_north",
      cta: "Mua ngay hôm nay",
      music: "none",
    },
  });
  assert.equal(v1.form.customer_notes, "giữ chữ\nkhông thêm");
  assert.equal(v1.form.audio_mode, "voiceover_music");
  assert.equal(v1.form.cta_type, "custom");
  assert.equal(v1.form.cta, "Mua ngay hôm nay");
  assert.equal(v1.form.music, "ai_choose");
  assert.equal(
    cloneForm({ order_type: "photo", quantity: 1, form: { image_role: "banner" } }).form.image_role,
    "cover",
  );
});

test("uploads: per-slot types and sizes, HEIC message, side rules, logo alpha", () => {
  assert.equal(fileTypeError("image/png", 1000, cfg, "logo"), null);
  assert.ok(fileTypeError("image/jpeg", 1000, cfg, "logo"));
  assert.ok(fileTypeError("image/png", 5 * 1048576 + 1, cfg, "logo"));
  assert.equal(fileTypeError("video/mp4", 99 * 1048576, cfg, "reference_video"), null);
  assert.equal(fileTypeError("video/quicktime", 1000, cfg, "reference_video"), null);
  assert.ok(fileTypeError("video/mp4", 101 * 1048576, cfg, "reference_video"));
  assert.ok(fileTypeError("image/png", 1000, cfg, "reference_video"));
  assert.ok(fileTypeError("video/mp4", 1000, cfg, "product"));
  assert.equal(fileTypeError("image/webp", 1000, cfg, "reference"), null);
  // HEIC is refused with a clear sentence, also when the browser reports no type
  for (const [t, n] of [
    ["image/heic", "a.heic"],
    ["image/heif", "a.heif"],
    ["", "IMG_1.HEIC"],
  ])
    assert.match(fileTypeError(t, 1000, cfg, "product", n) ?? "", /HEIC/);
  assert.ok(sideBlockError(499, 2000));
  assert.equal(sideBlockError(500, 2000), null);
  assert.equal(hasAlphaChannel([1, 2, 3, 255, 4, 5, 6, 255]), false);
  assert.equal(hasAlphaChannel([1, 2, 3, 255, 4, 5, 6, 0]), true);
});

test("customer text never says credit and the update notice matches Anh's wording", () => {
  for (const x of [QUANTITY_NOTE, UPDATING_TEXT, RIGHTS_TEXT, MUSIC_NOTE])
    assert.ok(!/credit/i.test(x), x);
  assert.equal(UPDATING_TEXT, "Tính năng đang được cập nhật, vui lòng thử lại sau ít phút.");
  assert.match(
    RIGHTS_TEXT,
    /^Tôi có quyền sử dụng ảnh, logo, ảnh mẫu đã tải lên và chịu trách nhiệm/,
  );
});

// The /config body exactly as the API builds it (cmd/customer-service/internal/domain/media_form_v2.go MediaFormConfig +
// delivery/http/media_orders.go mediaConfig, API main 9b94e47): purpose -> order type -> rows, upload_kinds with content_types maps.
const API_CONFIG = {
  enabled: true,
  form_version: 2,
  fashion_categories: ["Thời trang"],
  categories: [
    "Thời trang",
    "Mỹ phẩm, làm đẹp",
    "Đồ gia dụng, nhà bếp",
    "Điện tử, phụ kiện",
    "Thực phẩm, đồ uống",
    "Mẹ và bé",
    "Nội thất, trang trí",
    "Thể thao, sức khỏe",
    "Khác",
  ],
  aspect_defaults: {
    shopee: {
      photo: [{ placement: "listing", aspect_ratio: "1:1" }],
      video: [{ placement: "listing", aspect_ratio: "9:16" }],
    },
    tiktok: {
      photo: [{ placement: "listing", aspect_ratio: "1:1" }],
      video: [{ placement: "listing", aspect_ratio: "9:16" }],
    },
    facebook: {
      photo: [
        { placement: "feed", aspect_ratio: "4:5" },
        { placement: "story", aspect_ratio: "9:16" },
        { placement: "banner", aspect_ratio: "16:9" },
      ],
      video: [
        { placement: "feed", aspect_ratio: "4:5" },
        { placement: "story", aspect_ratio: "9:16" },
      ],
    },
    web: {
      photo: [
        { placement: "listing", aspect_ratio: "1:1" },
        { placement: "banner", aspect_ratio: "16:9" },
      ],
      video: [
        { placement: "listing", aspect_ratio: "1:1" },
        { placement: "banner", aspect_ratio: "16:9" },
      ],
    },
    ads: {
      photo: [
        { placement: "feed", aspect_ratio: "4:5" },
        { placement: "story", aspect_ratio: "9:16" },
        { placement: "banner", aspect_ratio: "16:9" },
      ],
      video: [
        { placement: "feed", aspect_ratio: "4:5" },
        { placement: "story", aspect_ratio: "9:16" },
      ],
    },
    other: {
      photo: [
        { placement: "listing", aspect_ratio: "1:1" },
        { placement: "feed", aspect_ratio: "4:5" },
        { placement: "story", aspect_ratio: "9:16" },
        { placement: "banner", aspect_ratio: "16:9" },
      ],
      video: [
        { placement: "listing", aspect_ratio: "1:1" },
        { placement: "feed", aspect_ratio: "4:5" },
        { placement: "story", aspect_ratio: "9:16" },
        { placement: "banner", aspect_ratio: "16:9" },
      ],
    },
  },
  units_per_item: { photo: 1, video: 1 },
  script_min_chars: 20,
  script_max_chars: 250,
  max_extra_inputs: 5,
  upload_kinds: {
    product: {
      content_types: { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" },
      max_bytes: 10485760,
    },
    reference: {
      content_types: { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" },
      max_bytes: 10485760,
    },
    logo: { content_types: { "image/png": "png" }, max_bytes: 5242880 },
    reference_video: {
      content_types: { "video/mp4": "mp4", "video/quicktime": "mov" },
      max_bytes: 104857600,
    },
  },
  options: {
    presentation_type: [
      "product_only",
      "hands",
      "model_female",
      "model_male",
      "team_choice",
      "mannequin",
      "flat_lay",
      "hanger",
    ],
    style_preset: [
      "white_clean",
      "bright_modern",
      "warm_cozy",
      "luxury_dark",
      "pastel_cute",
      "natural_outdoor",
      "team_choice",
    ],
    video_type: ["intro", "demo", "creative_ad", "closeup", "team_choice"],
    opening_style: [
      "problem_solution",
      "feature_first",
      "before_after",
      "unboxing_closeup",
      "lifestyle_use",
      "team_choice",
    ],
    audio_mode: ["silent", "music_only", "voiceover_music", "voiceover_only"],
    cta_type: [
      "buy_now",
      "message_shop",
      "follow_shop",
      "see_more",
      "promo",
      "custom",
      "none",
      "team_choice",
    ],
    voice: [
      "female_north",
      "female_south",
      "male_north",
      "male_south",
      "team_choice",
      "none",
      "female",
      "male",
      "ai_choose",
    ],
    image_role: ["cover", "detail", "lifestyle", "mixed", "banner"],
    script_mode: ["team_writes", "customer_provides"],
  },
  max_photo_quantity: 10,
  max_video_quantity: 10,
  max_photo_inputs: 10,
  max_video_inputs: 5,
  max_input_bytes: 10485760,
  input_content_types: ["image/jpeg", "image/png", "image/webp"],
  fix_window_days: 7,
  retention_days: 30,
};

test("contract: the API /config body parses into every field the form uses", () => {
  const c = parseConfig(API_CONFIG);
  assert.equal(c.enabled, true);
  assert.equal(c.formVersion, 2);
  assert.deepEqual(c.fashionCategories, ["Thời trang"]);
  assert.equal(c.categories.length, 9);
  assert.deepEqual(c.unitsPerItem, { photo: 1, video: 1 });
  assert.deepEqual([c.scriptMin, c.scriptMax, c.maxExtraInputs], [20, 250, 5]);
  assert.deepEqual(
    [c.maxPhotoQuantity, c.maxVideoQuantity, c.maxPhotoInputs, c.maxVideoInputs],
    [10, 10, 10, 5],
  );
  assert.deepEqual(c.uploadKinds.logo, { types: ["image/png"], maxBytes: 5242880 });
  assert.deepEqual(c.uploadKinds.reference_video.types, ["video/mp4", "video/quicktime"]);
  assert.equal(c.options.video_type.length, 5);
  // purpose -> type orientation: every row the server sent is read, and it equals the built-in fallback table
  assert.deepEqual(c.aspectDefaults, FALLBACK_ASPECT_DEFAULTS);
  assert.deepEqual(
    placementsFor(c, "video", "facebook").map((r) => r.placement),
    ["feed", "story"],
  );
  assert.deepEqual(
    placementsFor(c, "photo", "other").map((r) => r.aspect_ratio),
    ["1:1", "4:5", "9:16", "16:9"],
  );
  // the old (type -> purpose) shape is NOT what the API sends; it must not be read as data
  const wrong = parseConfig({
    ...API_CONFIG,
    aspect_defaults: { photo: { facebook: [{ placement: "banner", aspect_ratio: "16:9" }] } },
  });
  assert.deepEqual(wrong.aspectDefaults, FALLBACK_ASPECT_DEFAULTS);
  // server upload kinds drive the slot checks
  assert.equal(fileTypeError("video/mp4", 100 * 1048576, c, "reference_video"), null);
  assert.ok(fileTypeError("video/mp4", 100 * 1048576 + 1, c, "reference_video"));
  // option filter: only codes the server lists are offered
  const narrowed = parseConfig({ ...API_CONFIG, options: { video_type: ["intro", "demo"] } });
  assert.deepEqual(
    onlyServerOptions(narrowed, "video_type", [
      { code: "intro" },
      { code: "demo" },
      { code: "closeup" },
    ]).map((o) => o.code),
    ["intro", "demo"],
  );
  assert.equal(onlyServerOptions(c, "unknown_key", [{ code: "a" }]).length, 1);
  // script limits come from the server
  const v = base("video", {
    audio_mode: "voiceover_only",
    script_mode: "customer_provides",
    script_text: "x".repeat(30),
  });
  const tight = parseConfig({ ...API_CONFIG, script_max_chars: 25 });
  assert.ok(validateOrder("video", v, 1, { fileCount: 1, files: files() }, tight).script_text);
  assert.equal(
    validateOrder("video", v, 1, { fileCount: 1, files: files() }, c).script_text,
    undefined,
  );
});

test("contract: a v2 body only carries keys the API form struct declares", () => {
  // formV2 json tags in media_form_v2.go (unknown keys are rejected by DisallowUnknownFields)
  const declared = new Set(
    "form_version rights_confirmed product_name product_type selling_points colors_materials product_size presentation_type purpose placement aspect_ratio primary_file_id min_input_side_px style_preset reference_file_ids reference_urls style_notes overlay_text overlay_position logo_mode logo_file_id avoid_options customer_notes image_role mix_allocation duration_seconds video_type opening_style opening_scene pace audio_mode music voice script_mode script_text subtitles cta_type cta reference_video_file_id risk_flags background lighting tone model_type key_message must_keep_notes must_avoid_notes voiceover_or_text input_angles".split(
      " ",
    ),
  );
  const full = files({
    product: ["a", "b"],
    reference: ["r"],
    logo: "l",
    referenceVideo: "v",
    minInputSidePx: 800,
  });
  for (const t of ["photo", "video"] as const) {
    const f = base(t, {
      presentation_type: "model_female",
      primary_file_id: "a",
      overlay_text: "x",
      logo_on: true,
      reference_url: "https://a.vn",
      style_notes: "n",
      customer_notes: "c",
      avoid_options: ["heavy_effects"],
      image_role: "mixed",
      mix: { cover: 1, detail: 1, lifestyle: 0 },
      audio_mode: "voiceover_music",
      script_mode: "customer_provides",
      script_text: "x".repeat(30),
      cta_type: "promo",
      cta: "c",
      opening_scene: "o",
      product_size: "s",
    });
    const form = buildCreateBody(t, f, 2, full, cfg).form as Record<string, unknown>;
    for (const k of Object.keys(form)) assert.ok(declared.has(k), k);
    // keys the API refuses from a client must never be sent
    for (const k of [
      "risk_flags",
      "duration_seconds",
      "key_message",
      "background",
      "lighting",
      "tone",
      "model_type",
      "must_keep_notes",
      "must_avoid_notes",
      "voiceover_or_text",
      "input_angles",
    ])
      assert.ok(!(k in form), k);
  }
});

test("team view: every code the API can store has a Vietnamese label (no bare codes)", () => {
  const all: Record<string, string[]> = {
    ...API_CONFIG.options,
    purpose: ["shopee", "tiktok", "facebook", "web", "ads", "other"],
    placement: ["listing", "feed", "story", "banner"],
    music: ["none", "upbeat", "calm", "trendy", "luxury", "ai_choose"],
    pace: ["slow", "medium", "fast"],
    overlay_position: ["top", "center", "bottom", "ai_choose"],
    logo_mode: ["none", "keep_on_product", "add_logo"],
    subtitles: ["on", "off"],
    avoid_options: [
      "wrong_color",
      "cut_logo",
      "add_text",
      "heavy_effects",
      "change_shape",
      "add_props",
      "retouch_skin",
    ],
  };
  for (const [key, codes] of Object.entries(all))
    for (const code of codes) {
      const row = formEntries({ form_version: 2, [key]: code }).find(
        ([l]) => l !== "Phiên bản form",
      );
      assert.ok(row && row[1] !== code, `${key}=${code}`);
    }
});
