import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  creditText,
  creditsFromMs,
  formatCreditMinutes,
} from "../src/features/platform-admin/creditFormat.ts";
import { costParts } from "../src/features/platform-admin/sessionCostFormat.ts";
import { buildOverviewModel } from "../src/features/platform-admin/views/overviewModel.ts";

const src = (path: string) =>
  readFileSync(new URL(`../src/features/platform-admin/${path}`, import.meta.url), "utf8");

test("credit shows 1 credit = 1 minute, floored to one decimal and never rounded up", () => {
  assert.equal(creditsFromMs(90 * 60000), "90");
  assert.equal(creditsFromMs(89 * 60000 + 59000), "89,9");
  assert.equal(creditsFromMs(5999), "0");
  assert.equal(creditsFromMs(6000), "0,1");
  assert.equal(formatCreditMinutes(2.99999), "2,9");
  assert.equal(creditText(150000), "2,5 credit");
});

test("a cost cell separates the estimate from what is not counted", () => {
  const ok = { availability: "available", reason: "", value: 1.5 } as const;
  const none = { availability: "unknown", reason: "rate_not_configured", value: null } as const;
  assert.match(costParts(ok, "2026-10-22", null).estimate ?? "", /bảng giá 2026-10-22/);
  assert.equal(costParts(ok, null, null).missing, null);
  assert.equal(costParts(none, null, null).estimate, null);
  assert.equal(costParts(none, null, null).missing, "chưa cấu hình đơn giá");
});

test("menu: tabs stay under their parent; Studio and regions are capability-gated", () => {
  const nav = src("AdminNavigation.tsx");
  assert.match(nav, /view === "feedback" \|\| view === "survey"\s*\? "customer-care"/);
  assert.match(nav, /capabilityGatedViews = \["studio-usage", "geography"\]/);
  for (const group of ["Kinh doanh", "Phân tích", "Vận hành", "Hệ thống"])
    assert.ok(nav.includes(`label: "${group}"`), group);
});

test("overview hides Studio cards and notices while their producer has not answered", () => {
  const failed = { key: "k", kind: "unavailable" } as const;
  const loading = { key: "k", kind: "loading" } as const;
  const model = buildOverviewModel({
    revenue: loading,
    overview: loading,
    web: loading,
    studio: failed,
    realtime: failed,
    feedback: loading,
    livestreamNow: { availability: "loading", value: null },
  });
  assert.ok(
    !model.cards.some((card) => card.id === "studio_active_users" || card.id === "studio_online"),
  );
  assert.ok(!model.notices.some((notice) => notice.includes("Studio")));
});

test("web analytics and contact lists say empty, not enabled, no access or retry", () => {
  const web = src("views/WebAnalyticsView.tsx");
  for (const text of [
    "Chưa bật đo lường",
    "Chưa có lượt truy cập trong kỳ",
    "Bạn không có quyền xem.",
    "Không tải được dữ liệu",
    "Chỉ tính lượt truy cập đã đồng ý đo lường.",
  ])
    assert.ok(web.includes(text), text);
  const survey = src("views/SurveyContactsPanel.tsx");
  for (const text of [
    "Khách đồng ý nhận khảo sát",
    "Chưa có khách đồng ý qua kênh này.",
    "Không tải được danh sách",
  ])
    assert.ok(survey.includes(text), text);
  assert.ok(src("views/FeedbackView.tsx").includes("Chưa có góp ý."));
  assert.ok(src("components/AdminState.tsx").includes("Thử lại"));
});

test("credit and cost page has three tabs and keeps the manual grant under customer credit", () => {
  const view = src("views/CreditCostsView.tsx");
  for (const text of [
    "Credit khách hàng",
    "Chi phí phiên",
    "Ngân sách hệ thống",
    "1 credit = 1 phút",
  ])
    assert.ok(view.includes(text), text);
  assert.doesNotMatch(view, /Thời gian Live Credit/);
});
