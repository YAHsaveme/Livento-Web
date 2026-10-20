import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  createCustomerFeedbackApi,
  isCustomerFeedbackInputValid,
  type CustomerFeedbackInput,
} from "../src/api/customerFeedback.ts";

class FakeTransport {
  token = "merchant-access-token";
  calls: Array<{ path: string; options: Record<string, unknown> }> = [];

  request<T>(path: string, options: Record<string, unknown>): Promise<T> {
    this.calls.push({ path, options });
    return Promise.resolve({
      id: "feedback-1",
      category: "usability",
      rating: 5,
      message: "Dễ sử dụng",
      allow_follow_up: false,
      source: "studio",
      created_at: "2026-10-09T12:00:00Z",
    } as T);
  }
}

test("feedback API uses merchant transport, exact workspace path and allowlisted body", async () => {
  const transport = new FakeTransport();
  const api = createCustomerFeedbackApi(transport as never);
  const input: CustomerFeedbackInput = {
    category: "usability",
    rating: 5,
    message: "Dễ sử dụng",
    allow_follow_up: false,
  };

  await api.submitCustomerFeedback("workspace-123", input);
  assert.equal(transport.calls.length, 1);
  assert.equal(transport.calls[0].path, "/workspaces/workspace-123/customer/feedback");
  assert.deepEqual(transport.calls[0].options, {
    method: "POST",
    body: {
      category: "usability",
      rating: 5,
      message: "Dễ sử dụng",
      allow_follow_up: false,
    },
  });
  const serialized = JSON.stringify(transport.calls[0].options);
  for (const forbidden of ["email", "phone", "source", "user_id", "tenant_id"]) {
    assert.equal(serialized.includes(`\"${forbidden}\"`), false, forbidden);
  }
});

test("feedback API refuses to operate without a merchant access token", async () => {
  const transport = new FakeTransport();
  transport.token = ""; // ApiTransport exposes platform-admin credentials as an empty merchant token.
  const api = createCustomerFeedbackApi(transport as never);
  await assert.rejects(
    api.submitCustomerFeedback("workspace-123", {
      category: "product",
      message: "Useful feedback",
      allow_follow_up: false,
    }),
    /merchant/i,
  );
  assert.equal(transport.calls.length, 0);
});

test("feedback validation is Unicode-aware and keeps rating optional", () => {
  assert.equal(
    isCustomerFeedbackInputValid({ category: "product", message: "OK", allow_follow_up: false }),
    true,
  );
  assert.equal(
    isCustomerFeedbackInputValid({
      category: "product",
      rating: 1,
      message: "OK",
      allow_follow_up: false,
    }),
    true,
  );
  assert.equal(
    isCustomerFeedbackInputValid({
      category: "product",
      rating: 5,
      message: "OK",
      allow_follow_up: false,
    }),
    true,
  );
  assert.equal(
    isCustomerFeedbackInputValid({
      category: "product",
      rating: 0,
      message: "OK",
      allow_follow_up: false,
    }),
    false,
  );
  assert.equal(
    isCustomerFeedbackInputValid({
      category: "product",
      rating: 6,
      message: "OK",
      allow_follow_up: false,
    }),
    false,
  );
  assert.equal(
    isCustomerFeedbackInputValid({
      category: "unknown" as never,
      message: "OK",
      allow_follow_up: false,
    }),
    false,
  );
  assert.equal(
    isCustomerFeedbackInputValid({ category: "product", message: " x ", allow_follow_up: false }),
    false,
  );
  assert.equal(
    isCustomerFeedbackInputValid({
      category: "product",
      message: "ộ".repeat(4000),
      allow_follow_up: false,
    }),
    true,
  );
  assert.equal(
    isCustomerFeedbackInputValid({
      category: "product",
      message: "ộ".repeat(4001),
      allow_follow_up: false,
    }),
    false,
  );
});

test("feedback dialog is plain-text, asks no duplicate contact fields, and defaults follow-up off", async () => {
  const source = await readFile(
    new URL("../src/components/CustomerFeedbackDialog.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
  assert.match(source, /useState\(false\)/);
  assert.match(source, /value=\{message\}/);
  assert.match(source, /disabled=\{!valid \|\| saving\}/);
  assert.match(source, /Cho phép LIVENTO liên hệ lại về phản hồi này/);
  assert.doesNotMatch(source, /type=["']email["']|type=["']tel["']/);
});

test("MerchantApp wires a top-bar feedback trigger to the active workspace", async () => {
  const layout = await readFile(new URL("../src/components/layout.tsx", import.meta.url), "utf8");
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(layout, /onFeedback:\s*\(\) => void/);
  assert.match(layout, /Góp ý cho LIVENTO/);
  assert.match(app, /setFeedbackOpen\(true\)/);
  assert.match(app, /tenantID=\{activeTenantID\}/);
  assert.match(app, /<CustomerFeedbackDialog/);
});
test("feedback dialog reset lifecycle ignores callback identity while open", async () => {
  const source = await readFile(
    new URL("../src/components/CustomerFeedbackDialog.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /const onCloseRef = useRef\(onClose\)/);
  assert.match(source, /onCloseRef\.current = onClose/);
  assert.match(source, /\}, \[open\]\);/);
  assert.doesNotMatch(source, /\}, \[open, onClose\]\);/);
});

test("feedback modal moves, traps and restores keyboard focus", async () => {
  const source = await readFile(
    new URL("../src/components/CustomerFeedbackDialog.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /const dialogRef = useRef<HTMLElement \| null>\(null\)/);
  assert.match(source, /const previousFocusRef = useRef<HTMLElement \| null>\(null\)/);
  assert.match(
    source,
    /previousFocusRef\.current =\s+document\.activeElement instanceof HTMLElement/,
  );
  assert.match(source, /event\.key (?:===|!==) "Tab"/);
  assert.match(source, /event\.shiftKey/);
  assert.match(source, /querySelectorAll<HTMLElement>/);
  assert.match(source, /previousFocusRef\.current\?\.focus\(\)/);
  assert.match(source, /ref=\{dialogRef\}/);
  assert.match(source, /tabIndex=\{-1\}/);
});
test("feedback close controls cannot dismiss while submission is pending", async () => {
  const source = await readFile(
    new URL("../src/components/CustomerFeedbackDialog.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /className="feedback-dialog-close"[\s\S]{0,180}disabled=\{saving\}/);
  assert.match(source, /onClick=\{\(\) => \{\s*if \(!saving\) onClose\(\);\s*\}\}/);
});
test("Vite proxies workspace feedback submissions to customer-service", async () => {
  const vite = await readFile(new URL("../vite.config.ts", import.meta.url), "utf8");
  assert.match(vite, /\^\/api\/v1\/workspaces\/\[\^\/\]\+\/customer\/feedback/);
  assert.match(vite, /customer\/feedback[\s\S]{0,160}127\.0\.0\.1:8012/);
});
