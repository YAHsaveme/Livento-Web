import assert from "node:assert/strict";
import test from "node:test";
import { resetErrorMessage, validateResetForm } from "../src/auth/passwordReset.ts";

test("reset form validates code, length and confirmation in order", () => {
  const ok = { code: "123456", password: "New-Password-2026!", confirmation: "New-Password-2026!" };
  assert.equal(validateResetForm(ok), "");
  assert.match(validateResetForm({ ...ok, code: "12345" }), /6 chữ số/);
  assert.match(
    validateResetForm({ ...ok, password: "short", confirmation: "short" }),
    /12 đến 128/,
  );
  assert.match(validateResetForm({ ...ok, confirmation: "other" }), /chưa khớp/);
});

test("only invalid-code statuses become the expired-code message", () => {
  assert.match(resetErrorMessage(401, "x"), /hết hạn/);
  assert.equal(resetErrorMessage(503, "tạm thời"), "tạm thời");
  assert.equal(resetErrorMessage(undefined, "mạng"), "mạng");
});
