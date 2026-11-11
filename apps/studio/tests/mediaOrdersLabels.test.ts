import assert from "node:assert/strict";
import { test } from "node:test";
import { HISTORY_EVENTS, STATUS_LABEL, historyInfo } from "../src/features/media-orders/model.ts";
import {
  formEntries,
  formGroups,
  humanizeCode,
  riskChips,
} from "../src/features/media-orders/briefOptions.ts";

// Mọi mã mà API customer-service (domain/media_brief.go, media_form_v2.go) chấp nhận cho từng trường chọn.
const API_CODES: Record<string, string[]> = {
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
  purpose: ["shopee", "tiktok", "facebook", "web", "ads", "other"],
  placement: ["listing", "feed", "story", "banner"],
  image_role: ["cover", "detail", "lifestyle", "banner", "mixed"],
  input_angles: ["front", "back", "side", "top", "detail", "in_use", "packaging"],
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
  pace: ["slow", "medium", "fast"],
  audio_mode: ["silent", "music_only", "voiceover_music", "voiceover_only"],
  music: ["none", "upbeat", "calm", "trendy", "luxury", "ai_choose"],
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
  script_mode: ["team_writes", "customer_provides"],
  subtitles: ["on", "off"],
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
  background: ["white", "solid_color", "indoor", "outdoor", "luxury", "ai_choose"],
  lighting: ["soft_natural", "bright_studio", "warm", "dramatic", "ai_choose"],
  tone: ["bright_fresh", "warm", "cool", "pastel", "dark_luxury", "ai_choose"],
  model_type: ["none", "hands_only", "female", "male", "ai_choose"],
  overlay_position: ["top", "center", "bottom", "ai_choose"],
  logo_mode: ["none", "keep_on_product", "add_logo"],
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

test("mọi mã API đều có nhãn tiếng Việt, không lộ snake_case", () => {
  for (const [field, codes] of Object.entries(API_CODES)) {
    for (const code of codes) {
      const [[, value]] = formEntries({ [field]: code });
      assert.ok(value && !/[a-z]+_[a-z]+/.test(value), `${field}=${code} -> ${value}`);
      assert.notEqual(value, code, `${field}=${code} chưa có nhãn`);
      assert.match(value, /^\p{Lu}/u, `${field}=${code} phải hoa đầu câu: ${value}`);
    }
  }
});

test("mã lạ hiện mềm: bỏ gạch dưới, hoa đầu câu", () => {
  assert.equal(humanizeCode("no_extra_props"), "No extra props");
  assert.equal(humanizeCode("problem"), "Problem");
  assert.equal(humanizeCode("a-b__c"), "A b c");
  assert.equal(humanizeCode("_"), "");
  assert.deepEqual(formEntries({ opening_style: "new_hook_x" }), [
    ["Cảnh mở đầu (kiểu)", "New hook x"],
  ]);
  assert.deepEqual(formEntries({ avoid_options: ["add_props", "brand_new_rule"] }), [
    ["Không được làm thêm", "Thêm đạo cụ, vật lạ, Brand new rule"],
  ]);
  assert.deepEqual(formEntries({ future_field: "x" }), [["Future field", "x"]]);
  assert.deepEqual(riskChips({ risk_flags: ["demo_video", "some_new_flag"] }), [
    "Video trình diễn",
    "Some new flag",
  ]);
  assert.deepEqual(formEntries({ mix_allocation: { cover: 2, new_kind: 1 } }), [
    ["Số ảnh theo từng loại", "Ảnh bìa 2, New kind 1"],
  ]);
});

test("nhóm chi tiết đơn của khách không còn mã lạ", () => {
  const groups = formGroups({
    opening_style: "problem_solution",
    script_mode: "customer_provides",
  });
  const text = JSON.stringify(groups);
  assert.ok(!text.includes("problem_solution") && !text.includes("customer_provides"));
});

// event_type API ghi cho đơn (repository/media_orders.go): đủ nhãn + mô tả ngắn cho khách.
const API_EVENTS = [
  "created",
  "claimed",
  "needs_info",
  "info_replied",
  "results_attached",
  "delivered",
  "fix_requested",
  "fix_accepted",
  "fix_rejected",
  "cancelled",
  "refunded",
  "refund_done",
];

test("lịch sử đơn: mỗi sự kiện API có nhãn và mô tả, không dùng chữ credit", () => {
  for (const e of API_EVENTS) {
    const info = historyInfo(e);
    assert.ok(info.label && info.note, e);
    assert.ok(!/credit|_/.test(info.label + info.note), e);
  }
  assert.deepEqual(Object.keys(HISTORY_EVENTS).sort(), [...API_EVENTS].sort());
});

test("lịch sử đơn: mã lạ rơi về nhãn trạng thái hoặc câu chung", () => {
  assert.equal(historyInfo("in_progress").label, STATUS_LABEL.in_progress);
  assert.deepEqual(historyInfo("something_new"), { label: "Cập nhật đơn", note: "" });
});
