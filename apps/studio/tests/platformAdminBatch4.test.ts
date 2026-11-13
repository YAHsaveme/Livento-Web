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
  assert.equal(creditsFromMs(0), "0");
  assert.equal(creditsFromMs(5999), "<0,1");
  assert.equal(creditsFromMs(-5000), ">-0,1");
  assert.equal(creditsFromMs(-270001), "-4,5");
  assert.equal(creditsFromMs(6000), "0,1");
  assert.equal(formatCreditMinutes(2.99999), "2,9");
  assert.equal(creditText(150000), "2,5 phút live");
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
  for (const group of [
    "Tổng quan",
    "Đơn hàng nội dung",
    "Khách hàng & hỗ trợ",
    "Doanh thu & thanh toán",
    "Phân tích",
    "Vận hành",
    "Hệ thống",
  ])
    assert.ok(nav.includes(`label: "${group}"`), group);
});

test("overview hides Studio cards only when the producer is not found; real failures stay visible", () => {
  const disabled = { key: "k", kind: "disabled" } as const;
  const failed = { key: "k", kind: "unavailable" } as const;
  const loading = { key: "k", kind: "loading" } as const;
  const base = {
    revenue: loading,
    overview: loading,
    web: loading,
    feedback: loading,
    livestreamNow: { availability: "loading", value: null },
  } as const;
  const hidden = buildOverviewModel({ ...base, studio: disabled, realtime: disabled });
  assert.ok(
    !hidden.cards.some((card) => card.id === "studio_active_users" || card.id === "studio_online"),
  );
  assert.ok(!hidden.notices.some((notice) => notice.includes("Studio")));
  const fault = buildOverviewModel({ ...base, studio: failed, realtime: failed });
  assert.ok(fault.cards.some((card) => card.id === "studio_active_users"));
  assert.ok(fault.cards.some((card) => card.id === "studio_online"));
  assert.ok(fault.notices.some((notice) => notice.includes("Studio")));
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

test("credit and cost page has three tabs and keeps the manual grant under the customer wallet tab", () => {
  const view = src("views/CreditCostsView.tsx");
  for (const text of [
    "Ví khách hàng",
    "Chi phí phiên",
    "Ngân sách hệ thống",
    "Ví của khách gồm phút live, lượt ảnh và lượt video",
  ])
    assert.ok(view.includes(text), text);
  assert.doesNotMatch(view, /Thời gian Live Credit/);
});

test("contact settings explain unverified phone and normalise +840 numbers; web traffic splits off and error", () => {
  const settings = readFileSync(
    new URL("../src/components/CustomerContactSettings.tsx", import.meta.url),
    "utf8",
  );
  assert.match(settings, /PHONE_VERIFICATION_REQUIRED/);
  assert.match(
    settings,
    /Số điện thoại cần được xác minh trước\. Hiện chưa đổi được số; email vẫn lưu bình thường\./,
  );
  assert.match(settings, /\+\?84\(\?=0\?/);
  const traffic = readFileSync(
    new URL("../src/components/analytics/WebTrafficAnalytics.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(traffic.includes("Chưa bật đo lường") && traffic.includes("Không tải được dữ liệu"));
});
