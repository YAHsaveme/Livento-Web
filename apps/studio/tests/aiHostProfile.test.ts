import assert from "node:assert/strict";
import { test } from "node:test";
import {
  aiHostProfileError,
  aiHostSaveError,
  canEditAIHost,
} from "../src/components/aiHostProfileRules.ts";

test("only owner/admin can edit a host, including when membership is unknown", () => {
  for (const role of ["owner", "admin"]) assert.equal(canEditAIHost(role), true);
  for (const role of [undefined, "", "member", "operator", "content", "moderator", "viewer"])
    assert.equal(canEditAIHost(role), false);
});

test("host name uses trimmed 2-120 characters and optional description up to 500", () => {
  for (const name of ["", "  ", " A ", "a".repeat(121)]) assert.ok(aiHostProfileError(name, ""));
  for (const name of ["Ly", " Trúc Ly ", "a".repeat(120)])
    assert.equal(aiHostProfileError(name, ""), "");
  assert.equal(aiHostProfileError("Trúc Ly", "a".repeat(500)), "");
  assert.ok(aiHostProfileError("Trúc Ly", "a".repeat(501)));
});

test("host save failures show actionable Vietnamese messages without backend internals", () => {
  for (const status of [400, 401, 403, 404, 422, 429, 500, 503]) {
    const message = aiHostSaveError({ status, message: "sql private detail" });
    assert.match(message, /Vui lòng|quyền/);
    assert.doesNotMatch(message, /sql|private/);
  }
  assert.match(aiHostSaveError(new TypeError("network")), /thử lại/);
});
