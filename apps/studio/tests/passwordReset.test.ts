import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  meetsServerPasswordRule,
  resetFailureMessage,
  validateResetForm,
  readableAuthError,
} from "@livento/web-contract";

const fail = (status: number) => Object.assign(new Error("English server text"), { status });
const ok = { code: "123456", password: "New-Password-2026!", confirmation: "New-Password-2026!" };

test("auth failures never expose server text and preserve specific status guidance", () => {
  const expected = new Map([
    [401, "Email hoặc mật khẩu chưa chính xác."],
    [409, "Email này đã được sử dụng."],
    [429, "Bạn thử quá nhiều lần. Hãy đợi một lúc rồi thử lại."],
    [403, "Bạn chưa có quyền thực hiện yêu cầu này. Hãy đăng nhập lại hoặc liên hệ Livento."],
    [400, "Thông tin chưa hợp lệ. Hãy kiểm tra lại thông tin đã nhập."],
    [422, "Thông tin chưa hợp lệ. Hãy kiểm tra lại thông tin đã nhập."],
  ]);
  for (const [status, message] of expected) {
    assert.equal(readableAuthError(fail(status)), message);
    assert.equal(readableAuthError(new Error(`HTTP ${status}: English server text`)), message);
    assert.equal(readableAuthError({ status, message: "English server text" }), message);
  }
  assert.equal(
    readableAuthError(new TypeError("Failed to fetch")),
    "Chưa thể kết nối. Hãy kiểm tra mạng rồi thử lại.",
  );
  assert.equal(readableAuthError({ code: "LOGIN_THROTTLED" }), expected.get(429));
  for (const error of [new Error("Unknown English error"), "English failure", null, fail(500)])
    assert.equal(readableAuthError(error), "Không thể hoàn tất yêu cầu. Vui lòng thử lại.");
});

test("password rule mirrors the server: runes and three of four groups", () => {
  assert.equal(meetsServerPasswordRule("abcdefghijkl"), false); // 12 chars, 1 group
  assert.equal(meetsServerPasswordRule("abcdefgh1234"), false); // 2 groups
  assert.equal(meetsServerPasswordRule("Abcdefgh1234"), true);
  assert.equal(meetsServerPasswordRule("Ab1!"), false);
  assert.equal(meetsServerPasswordRule("😀".repeat(11) + "aA1"), true); // 14 runes, 28 UTF-16 units
  assert.equal(meetsServerPasswordRule("😀".repeat(8) + "aA1"), false); // 11 runes, 19 UTF-16 units
  assert.equal(meetsServerPasswordRule("😀".repeat(9) + "aA1"), true); // 12 runes, but 21 units
  assert.equal(meetsServerPasswordRule("aA1!" + "x".repeat(125)), false); // 129 runes
  assert.equal(meetsServerPasswordRule("aA1!" + "x".repeat(124)), true); // 128 runes
});

test("both registration forms submit server-valid Unicode passwords independently of the strength meter", () => {
  assert.equal(meetsServerPasswordRule("ĐẸỖđẹỗ!!!!!!"), true);
  for (const relative of [
    "../src/site/auth/RegisterPage.tsx",
    "../../site/components/auth/RegisterForm.tsx",
  ]) {
    const source = readFileSync(new URL(relative, import.meta.url), "utf8");
    assert.match(source, /if \(!meetsServerPasswordRule\(password\)\)/);
    assert.doesNotMatch(source, /if \([^\n]*strength\s*</);
  }
});

test("reset form validates code, password rule and confirmation in order", () => {
  assert.equal(validateResetForm(ok), "");
  assert.match(validateResetForm({ ...ok, code: "12345" }), /6 chữ số/);
  assert.match(
    validateResetForm({ ...ok, password: "abcdefghijkl", confirmation: "abcdefghijkl" }),
    /ba nhóm/,
  );
  assert.match(validateResetForm({ ...ok, confirmation: "other" }), /chưa khớp/);
});

test("reset failures map by status and never claim a wrong code for 400", () => {
  assert.match(resetFailureMessage(fail(401)), /Mã không đúng hoặc đã hết hạn/);
  assert.doesNotMatch(resetFailureMessage(fail(400)), /Mã không đúng/);
  assert.match(resetFailureMessage(fail(400)), /ba nhóm/);
  assert.match(resetFailureMessage(fail(404)), /Gửi lại mã/);
  assert.match(resetFailureMessage(fail(429)), /đợi một phút/);
  assert.match(resetFailureMessage(fail(503)), /tạm thời/);
  assert.match(resetFailureMessage(new TypeError("network")), /tạm thời/);
  assert.doesNotMatch(resetFailureMessage(fail(503)), /English/);
});
