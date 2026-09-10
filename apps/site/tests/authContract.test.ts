import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  passwordStrength,
  readStudioEntryIntent,
  safeReturnPath,
  validateEmail,
  workspaceSlug,
} from "@livento/web-contract";
import { legacyStudioHref, migrationHref } from "../lib/legacy.ts";

describe("shared authentication and bridge safety", () => {
  it("rejects open redirects", () => {
    assert.equal(safeReturnPath("https://malicious.example"), "/studio");
    assert.equal(safeReturnPath("//malicious.example"), "/studio");
    assert.equal(safeReturnPath("/studio?project=abc"), "/studio?project=abc");
  });

  it("uses the same validation rules as Vite", () => {
    assert.equal(validateEmail("operator@livento.vn"), true);
    assert.equal(validateEmail("operator@"), false);
    assert.equal(passwordStrength("Livento!2026Secure"), 4);
    assert.match(workspaceSlug("Công ty Ánh Dương"), /^cong-ty-anh-duong-[a-f0-9]{6}$/);
  });

  it("creates a reversible Vite Studio bridge", () => {
    const url = new URL(
      legacyStudioHref({ intent: "duplicate", project: "project-01", workspace: "workspace-01" }),
    );
    assert.equal(url.pathname, "/studio");
    assert.deepEqual(readStudioEntryIntent(url.searchParams), {
      intent: "duplicate",
      projectID: "project-01",
      workspaceID: "workspace-01",
    });
    assert.ok(["http:", "https:"].includes(url.protocol));
    assert.equal(migrationHref("/dang-nhap"), "/dang-nhap");
    assert.equal(new URL(migrationHref("/san-pham")).pathname, "/san-pham");
  });

  it("drops malformed Studio bridge parameters", () => {
    assert.deepEqual(readStudioEntryIntent("?intent=delete&project=../../secret&workspace="), {
      intent: null,
      projectID: "",
      workspaceID: "",
    });
  });
});
