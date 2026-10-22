import assert from "node:assert/strict";
import test from "node:test";
import {
  needsAccountVerification,
  verificationReturnPath,
} from "../src/auth/accountVerification.ts";

function token(payload: Record<string, unknown>) {
  return `header.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.fixture`;
}
test("unverified or outdated legal claims show account gate; the API remains authority", () => {
  assert.equal(
    needsAccountVerification(token({ email_verified: false, legal_version: "2026-10-21" })),
    true,
  );
  assert.equal(
    needsAccountVerification(token({ email_verified: true, legal_version: "2026-10-20" })),
    true,
  );
  assert.equal(
    needsAccountVerification(token({ email_verified: true, legal_version: "2026-10-21" })),
    false,
  );
  assert.equal(needsAccountVerification("invalid"), false); // API rejects malformed/legacy credentials
  assert.equal(needsAccountVerification(token({})), false); // API decides legacy token eligibility
});
test("verification preserves an encoded local handoff without appending its query at the outer level", () => {
  const input = "/tham-gia?token=fixture&mode=join";
  const result = new URL(verificationReturnPath(input), "https://fixture.invalid");
  assert.equal(result.pathname, "/studio");
  assert.equal(result.searchParams.get("verify"), "1");
  assert.equal(result.searchParams.get("returnTo"), input);
  assert.equal(result.searchParams.has("mode"), false);
});
