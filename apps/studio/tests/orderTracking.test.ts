import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  applyError,
  applySuccess,
  classifyError,
  codeErrors,
  countLabel,
  draftsFrom,
  initialView,
  isFinal,
  needsCheckTotal,
  orderTrackingFlag,
  parseSettings,
  parseTracking,
  sampleComment,
  settingsBody,
  settingsClosed,
  viewFor,
} from "../src/features/order-tracking/adapter.ts";

const fx = JSON.parse(
  readFileSync(new URL("./fixtures/orderTracking/contract.json", import.meta.url), "utf8"),
);
const clone = (v: unknown) => JSON.parse(JSON.stringify(v));

test("flag: only the exact string true enables", () => {
  assert.equal(orderTrackingFlag("true"), true);
  for (const v of [undefined, "", "false", "1", "TRUE", true])
    assert.equal(orderTrackingFlag(v), false);
  assert.equal(orderTrackingFlag(), false); // no Vite env under node
});

test("people mode parses counts and labels", () => {
  const t = parseTracking(fx.tracking_people);
  assert.equal(t.count_mode, "people");
  assert.equal(countLabel(t.count_mode), "người chốt");
  assert.deepEqual(
    t.per_code.map((r) => [r.code, r.count, r.quantity, r.accepting]),
    [
      ["A01", 2, 5, true],
      ["B02", 0, 0, false],
    ],
  );
  assert.equal(needsCheckTotal(t), 1);
});

test("comments mode (hidden author) reads `comments` and says lượt chốt", () => {
  const t = parseTracking(fx.tracking_comments);
  assert.equal(countLabel(t.count_mode), "lượt chốt");
  assert.equal(t.per_code[0].count, 3);
  assert.equal(needsCheckTotal(t), 2);
  assert.equal(t.coverage.state, "draining");
});

test("additive totals missing default to 0; never-enabled parses", () => {
  const t = parseTracking(fx.tracking_never_enabled);
  assert.equal(t.needs_info_total, 0);
  assert.equal(t.coverage.state, "not_started");
});

test("bad shapes throw instead of becoming zeros", () => {
  const cases: Array<(d: Record<string, any>) => void> = [
    (d) => delete d.primary_count,
    (d) => (d.count_mode = "both"),
    (d) => (d.quantity_total = -1),
    (d) => (d.quantity_total = "5"),
    (d) => delete d.per_code[0].people, // people mode row without people
    (d) => (d.coverage.state = "unknown"),
    (d) => (d.per_code = null),
  ];
  for (const mutate of cases) {
    const d = clone(fx.tracking_people);
    mutate(d);
    assert.throws(() => parseTracking(d), /bad order tracking/);
  }
  assert.throws(() => parseTracking(null));
  assert.equal(classifyError(Object.assign(new Error(), { code: "BAD_SHAPE" })), "unavailable");
});

test("error classes", () => {
  assert.equal(classifyError({ status: 404, code: "ORDER_TRACKING_DISABLED" }), "disabled");
  assert.equal(classifyError({ status: 404, code: "SESSION_NOT_FOUND" }), "not_found");
  assert.equal(classifyError({ status: 410, code: "ORDER_TRACKING_EXPIRED" }), "expired");
  assert.equal(classifyError({ status: 403, code: "HTTP_ERROR" }), "forbidden");
  assert.equal(classifyError({ status: 401 }), "forbidden");
  assert.equal(classifyError({ status: 503, code: "ORDER_TRACKING_UNAVAILABLE" }), "unavailable");
  assert.equal(classifyError({ status: 503, code: "NETWORK_ERROR" }), "unavailable");
  assert.equal(isFinal("unavailable"), false);
  assert.equal(isFinal("expired"), true);
});

test("view: outage keeps last numbers as stale; no data = error, never zeros", () => {
  const key = "t|s";
  let v = initialView(key);
  assert.equal(v.status, "loading");
  assert.equal(v.data, null);
  v = applyError(v, { status: 503 });
  assert.deepEqual([v.status, v.data], ["unavailable", null]);
  v = applySuccess(v, parseTracking(fx.tracking_people));
  assert.equal(v.status, "ready");
  v = applyError(v, { status: 503 });
  assert.equal(v.status, "stale");
  assert.equal(v.data?.primary_count, 2);
  v = applyError(v, { status: 410 });
  assert.deepEqual([v.status, v.data], ["expired", null]);
});

test("view: an older watermark never replaces a newer snapshot; other key resets", () => {
  const newer = parseTracking(fx.tracking_comments); // watermark 20
  const older = parseTracking(fx.tracking_people); // watermark 12
  let v = applySuccess(initialView("k"), newer);
  v = applySuccess(v, older);
  assert.equal(v.data?.watermark, 20);
  assert.equal(viewFor(v, "other").data, null);
});

test("settings: drafts per product, body, closed states", () => {
  const s = parseSettings(fx.settings);
  const drafts = draftsFrom(s);
  assert.deepEqual(
    drafts.map((d) => [d.session_product_id, d.code, d.accepting]),
    [
      ["sp-1", "A01", false],
      ["sp-2", "", true],
    ],
  );
  drafts[1].code = " b02 ";
  assert.deepEqual(settingsBody(true, drafts), {
    enabled: true,
    codes: [
      { session_product_id: "sp-1", code: "A01", accepting: false },
      { session_product_id: "sp-2", code: "B02", accepting: true },
    ],
  });
  drafts[1].code = "";
  assert.equal(settingsBody(false, drafts).codes.length, 1); // empty code = no code
  assert.equal(settingsClosed(s), false);
  for (const st of ["ending", "ended", "canceled", "failed"])
    assert.equal(settingsClosed({ ...s, session_status: st }), true);
  for (const st of ["draft", "preparing", "live"])
    assert.equal(settingsClosed({ ...s, session_status: st }), false);
  assert.throws(() => parseSettings({ ...fx.settings, products: undefined }));
});

test("settings: code format and duplicates", () => {
  const row = (id: string, code: string) => ({
    session_product_id: id,
    product_name: id,
    code,
    accepting: true,
  });
  for (const ok of ["A0", "a01", "AB12CD34", " z9 "])
    assert.deepEqual(codeErrors([row("x", ok)]), {}, ok);
  for (const badCode of ["A", "1A", "A-01", "ABCDEFGHI", "Á01", "A 1"])
    assert.ok(codeErrors([row("x", badCode)]).x, badCode);
  const dup = codeErrors([row("a", "A01"), row("b", "a01"), row("c", "")]);
  assert.deepEqual(Object.keys(dup).sort(), ["a", "b"]);
  assert.match(dup.a, /trùng/);
});

test("sample comment", () => {
  assert.equal(sampleComment("A01"), "Chốt A01 1");
  assert.equal(sampleComment(""), "Chốt A01 1");
});
