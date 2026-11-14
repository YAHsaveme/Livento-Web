import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  applyError,
  applySuccess,
  autoEnableOnFirstCode,
  classifyError,
  afterPut,
  codeErrors,
  countLabel,
  hasSavedCode,
  pollMode,
  createSequencer,
  createTrackingPoller,
  draftsFrom,
  normalizeCode,
  POLL_MS,
  initialView,
  isFinal,
  needsCheckTotal,
  ORDER_OFF_NOTICE,
  orderOffNotice,
  orderTrackingFlag,
  parseSettings,
  parseTracking,
  sampleComment,
  settingsAccess,
  settingsBody,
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

test("additive totals absent = unknown (null), never 0; never-enabled parses", () => {
  const t = parseTracking(fx.tracking_never_enabled);
  assert.equal(t.needs_info_total, null);
  assert.equal(t.needs_review_total, null);
  assert.equal(needsCheckTotal(t), null);
  assert.equal(t.coverage.state, "not_started");
  const half = clone(fx.tracking_people);
  delete half.needs_review_total;
  assert.equal(needsCheckTotal(parseTracking(half)), null);
});

test("tracking: any missing field or wrong type is malformed (outage), never zeros", () => {
  const cases: Array<[string, (d: Record<string, any>) => void]> = [
    ["no primary_count", (d) => delete d.primary_count],
    ["no enabled", (d) => delete d.enabled],
    ["enabled string", (d) => (d.enabled = "true")],
    ["count_mode unknown", (d) => (d.count_mode = "both")],
    ["negative", (d) => (d.quantity_total = -1)],
    ["string number", (d) => (d.quantity_total = "5")],
    ["fraction", (d) => (d.primary_count = 1.5)],
    ["NaN", (d) => (d.watermark = Number.NaN)],
    ["additive wrong type", (d) => (d.needs_info_total = "1")],
    ["additive null", (d) => (d.needs_review_total = null)],
    ["row without people", (d) => delete d.per_code[0].people],
    ["row with both", (d) => (d.per_code[0].comments = 1)],
    ["row needs_info missing", (d) => delete d.per_code[0].needs_info],
    ["row needs_review missing", (d) => delete d.per_code[0].needs_review],
    ["row accepting string", (d) => (d.per_code[0].accepting = "false")],
    ["row accepting missing", (d) => delete d.per_code[0].accepting],
    ["row product_name missing", (d) => delete d.per_code[0].product_name],
    ["coverage unknown", (d) => (d.coverage.state = "unknown")],
    ["coverage missing", (d) => delete d.coverage],
    ["bad timestamp", (d) => (d.coverage.last_recorded_at = "hôm qua")],
    ["date only", (d) => (d.coverage.expires_at = "2027-01-30")],
    ["timestamp missing", (d) => delete d.coverage.tracking_started_at],
    ["read_at invalid", (d) => (d.read_at = "2026-13-45T99:00:00Z")],
    ["read_at null", (d) => (d.read_at = null)],
    ["per_code null", (d) => (d.per_code = null)],
  ];
  for (const [name, mutate] of cases) {
    const d = clone(fx.tracking_people);
    mutate(d);
    assert.throws(() => parseTracking(d), /bad order tracking/, name);
  }
  assert.throws(() => parseTracking(null));
  assert.equal(classifyError(Object.assign(new Error(), { code: "BAD_SHAPE" })), "unavailable");
});

test("settings: any missing field or wrong type is malformed", () => {
  const cases: Array<[string, (d: Record<string, any>) => void]> = [
    ["no enabled", (d) => delete d.enabled],
    ["editable string", (d) => (d.editable = "true")],
    ["no editable", (d) => delete d.editable],
    ["no status", (d) => delete d.session_status],
    ["unknown status", (d) => (d.session_status = "archived")],
    ["bad timestamp", (d) => (d.expires_at = "soon")],
    ["timestamp missing", (d) => delete d.tracking_started_at],
    ["code accepting string", (d) => (d.codes[0].accepting = "false")],
    ["code accepting missing", (d) => delete d.codes[0].accepting],
    ["code missing", (d) => delete d.codes[0].code],
    ["product id missing", (d) => delete d.products[1].product_id],
    ["product name missing", (d) => delete d.products[0].product_name],
    ["products missing", (d) => delete d.products],
  ];
  for (const [name, mutate] of cases) {
    const d = clone(fx.settings);
    mutate(d);
    assert.throws(() => parseSettings(d), /bad order tracking/, name);
  }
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

test("view: watermark 20 -> 503 -> watermark 12 keeps 20 AND the outage warning", () => {
  let v = applySuccess(initialView("k"), parseTracking(fx.tracking_comments)); // 20
  v = applyError(v, { status: 503 });
  assert.equal(v.status, "stale");
  v = applySuccess(v, parseTracking(fx.tracking_people)); // 12: rejected
  assert.deepEqual([v.status, v.data?.watermark], ["stale", 20]);
  const same = { ...parseTracking(fx.tracking_comments), primary_count: 4 }; // 20 again: accepted
  v = applySuccess(v, same);
  assert.deepEqual([v.status, v.data?.primary_count], ["ready", 4]);
});

function pollerHarness(opts: { poll: boolean; visible?: boolean }) {
  const log: string[] = [];
  let visible = opts.visible ?? true;
  let data = false;
  const timers = new Set<() => void>();
  const poller = createTrackingPoller({
    poll: opts.poll,
    isVisible: () => visible,
    hasData: () => data,
    load: () => log.push("load"),
    abort: () => log.push("abort"),
    every: (fn, ms) => {
      assert.equal(ms, POLL_MS);
      timers.add(fn);
      return () => timers.delete(fn);
    },
  });
  return {
    poller,
    log,
    timers,
    tick: () => [...timers].forEach((fn) => fn()),
    setVisible(value: boolean) {
      visible = value;
      poller.visibilityChanged();
    },
    gotData: () => (data = true),
  };
}

test("poller: hidden at mount loads nothing until visible, then loads at once", () => {
  const h = pollerHarness({ poll: true, visible: false });
  h.poller.start();
  h.tick();
  assert.deepEqual(h.log, []);
  assert.equal(h.timers.size, 0);
  h.setVisible(true);
  assert.deepEqual(h.log, ["load"]);
  assert.equal(h.timers.size, 1);
  h.tick();
  assert.deepEqual(h.log, ["load", "load"]);
});

test("poller: hiding aborts the request in flight and stops the timer; showing refreshes", () => {
  const h = pollerHarness({ poll: true });
  h.poller.start();
  h.setVisible(false);
  assert.deepEqual(h.log, ["load", "abort"]);
  assert.equal(h.timers.size, 0);
  h.tick();
  assert.deepEqual(h.log, ["load", "abort"]);
  h.setVisible(true);
  assert.deepEqual(h.log, ["load", "abort", "load"]);
  assert.equal(h.timers.size, 1); // one timer, never two
  h.setVisible(true);
  assert.equal(h.timers.size, 1);
  h.poller.stop();
  assert.equal(h.timers.size, 0);
  assert.equal(h.log.at(-1), "abort");
});

test("poller: without poll it loads until there is data, never on a timer", () => {
  const h = pollerHarness({ poll: false });
  h.poller.start();
  assert.equal(h.timers.size, 0);
  h.setVisible(false); // the first load was dropped before answering
  h.setVisible(true);
  assert.deepEqual(h.log, ["load", "abort", "load"]);
  h.gotData();
  h.setVisible(false);
  h.setVisible(true);
  assert.deepEqual(h.log, ["load", "abort", "load", "abort"]);
});

test("sequencer: only the newest settings request is adopted", () => {
  const A = "t|A";
  // PUT then GET (product list changed): the GET wins; the late PUT asks again.
  let seq = createSequencer();
  const put = seq.next(A);
  const get = seq.next(A);
  assert.equal(seq.isLatest(get, A), true);
  assert.equal(afterPut(seq, put, A), "refetch");
  // GET then PUT: the late GET (older snapshot) must not restore stale settings.
  seq = createSequencer();
  const get2 = seq.next(A);
  const put2 = seq.next(A);
  assert.equal(seq.isLatest(get2, A), false);
  assert.equal(afterPut(seq, put2, A), "adopt");
  // The refetch after a superseded PUT becomes the newest.
  const refetch = seq.next(A);
  assert.equal(seq.isLatest(put2, A), false);
  assert.equal(seq.isLatest(refetch, A), true);
});

test("sequencer: a PUT of session A answering after the user moved to B is dropped", () => {
  const seq = createSequencer();
  const putA = seq.next("t|A");
  // Moved to B: A's answer is neither adopted nor allowed to refetch A into B's form.
  assert.equal(afterPut(seq, putA, "t|B"), "drop");
  assert.equal(afterPut(seq, putA, ""), "drop"); // form unmounted
  assert.equal(seq.isLatest(putA, "t|B"), false);
  // Even a newest-numbered GET for A never counts as current for B.
  const getA = seq.next("t|A");
  assert.equal(seq.isLatest(getA, "t|B"), false);
  const getB = seq.next("t|B");
  assert.equal(seq.isLatest(getB, "t|B"), true);
});

test("pollMode: ended sessions keep polling while draining, stop when complete", () => {
  const draining = parseTracking(fx.tracking_comments); // coverage draining
  const v = (data: unknown, status = "ready") =>
    ({ key: "k", status, data }) as Parameters<typeof pollMode>[1];
  assert.equal(pollMode(false, initialView("k")), "once"); // report, nothing read yet
  assert.equal(pollMode(false, v(draining)), "poll");
  assert.equal(pollMode(false, v(draining, "stale")), "poll");
  const complete = { ...draining, coverage: { ...draining.coverage, state: "complete" } };
  assert.equal(pollMode(false, v(complete)), "off");
  assert.equal(pollMode(true, v(complete)), "off");
  const live = parseTracking(fx.tracking_people);
  assert.equal(pollMode(true, v(live)), "poll");
  assert.equal(pollMode(false, v(live)), "once");
  for (const s of ["disabled", "expired", "forbidden", "not_found"])
    assert.equal(pollMode(true, v(null, s)), "off", s);
  assert.equal(pollMode(true, v(null, "unavailable")), "poll");
});

test("tracking: primary_label must be a string", () => {
  for (const bad of [undefined, 3, null]) {
    const d = clone(fx.tracking_people);
    d.primary_label = bad;
    assert.throws(() => parseTracking(d), /bad order tracking/);
  }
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
});

test("settings access comes only from the server answer", () => {
  const s = parseSettings(fx.settings);
  for (const st of ["draft", "scheduled", "preparing", "ready"])
    assert.equal(settingsAccess({ ...s, editable: true, session_status: st }), "codes", st);
  for (const st of ["live", "paused"])
    assert.equal(settingsAccess({ ...s, editable: false, session_status: st }), "toggles", st);
  for (const st of ["ending", "ended", "canceled", "failed", "draft"])
    assert.equal(settingsAccess({ ...s, editable: false, session_status: st }), "closed", st);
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

// ---- C2: first-code auto-enable and the neutral off guide -----------------------------------

test("C2: first code ever + switch off => on; saved codes + off stays off; manual off latches", () => {
  // A session that never had a code, switch off, first code typed: the form flips it on.
  assert.equal(autoEnableOnFirstCode(false, true, false, false), true);
  // No draft code yet, switch already on, or a hand-turned-off switch (latched): no flip.
  assert.equal(autoEnableOnFirstCode(false, false, false, false), false);
  assert.equal(autoEnableOnFirstCode(false, true, true, false), false);
  assert.equal(autoEnableOnFirstCode(false, true, false, true), false);
  // Saved codes with the switch off is the owner's own choice: never forced on.
  assert.equal(autoEnableOnFirstCode(true, true, false, false), false);
});

test("C2: hasSavedCode reads the server answer only, normalized like the form", () => {
  const row = (code: string) => ({
    session_product_id: "sp-1",
    product_id: "p-1",
    product_name: "P",
    code,
    accepting: true,
  });
  assert.equal(hasSavedCode([]), false);
  assert.equal(hasSavedCode([row(""), row("  ")]), false);
  assert.equal(hasSavedCode([row(""), row(" a01 ")]), true);
});

test("C2: form flow — drafts of a session without saved codes, first typed code enables", () => {
  const s = parseSettings({ ...clone(fx.settings), enabled: false, codes: [] });
  const drafts = draftsFrom(s);
  assert.equal(
    drafts.every((d) => !normalizeCode(d.code)),
    true,
  );
  const draftHasCode = (list: typeof drafts) => list.some((d) => normalizeCode(d.code));
  // Before any code: no auto-enable, and the saved state raises no guide either.
  assert.equal(
    autoEnableOnFirstCode(hasSavedCode(s.codes), draftHasCode(drafts), false, false),
    false,
  );
  assert.equal(orderOffNotice(s.enabled, hasSavedCode(s.codes)), null);
  drafts[0].code = "A01"; // the owner types the first code
  assert.equal(
    autoEnableOnFirstCode(hasSavedCode(s.codes), draftHasCode(drafts), false, false),
    true,
  );
  // The owner flips it off by hand: latched, more codes never force it back on.
  assert.equal(
    autoEnableOnFirstCode(hasSavedCode(s.codes), draftHasCode(drafts), false, true),
    false,
  );
});

test("C2: off guide is neutral — states the fact and the way out, no error wording", () => {
  const notice = orderOffNotice(false, true);
  assert.equal(notice, ORDER_OFF_NOTICE);
  assert.match(notice ?? "", /chưa bật/);
  assert.match(notice ?? "", /Bật công tắc/);
  assert.doesNotMatch(notice ?? "", /lỗi/i);
  assert.doesNotMatch(notice ?? "", /ĐANG TẮT/);
  // Only the saved combination (saved codes + saved off) speaks; otherwise nothing.
  assert.equal(orderOffNotice(true, true), null);
  assert.equal(orderOffNotice(true, false), null);
  assert.equal(orderOffNotice(false, false), null);
});
