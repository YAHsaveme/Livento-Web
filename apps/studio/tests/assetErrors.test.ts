import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError } from "../src/api/errors.ts";
import {
  assetErrorText,
  asVietnameseAssetError,
} from "../src/features/studio-actions/assetErrors.ts";

// What a shop owner reads when saving a picture or a background framing is refused: the API's own
// text is English and technical ("Invalid request body"), so the codes of the asset endpoints get
// Vietnamese text of their own (kept local to the asset actions, like the other generic codes).

const CODES = [
  "BAD_REQUEST",
  "VALIDATION_ERROR",
  "NOT_FOUND",
  "SESSION_NOT_EDITABLE",
  "DUPLICATE_ATTACHMENT",
  "ARTIFACT_NOT_READY",
  "INTERNAL_ERROR",
];

test("every asset endpoint code has Vietnamese text without the server's English", () => {
  for (const code of CODES) {
    const text = assetErrorText(code);
    assert.ok(text, code);
    assert.match(text, /[ạảãàáâấầẩẫậăắằẳẵặẹẻẽèéêếềểễệỉĩịọỏõòóôốồổỗộơớờởỡợụủũùúưứừửữựỳỵỷỹđ]/i, code);
    assert.doesNotMatch(text, /Invalid request|unexpected error|must be/i, code);
  }
});

test("a refused body says the server may not know this kind of change yet", () => {
  assert.match(assetErrorText("BAD_REQUEST") ?? "", /chưa được cập nhật/);
});

test("a code that is not an asset code has no text here", () => {
  assert.equal(assetErrorText("NETWORK_ERROR"), undefined);
  assert.equal(assetErrorText("ENTITLEMENT_EXHAUSTED"), undefined);
  assert.equal(assetErrorText(undefined), undefined);
});

test("an API error is rethrown with the Vietnamese text and its code and status kept", () => {
  const original = new ApiError("Invalid request body", "BAD_REQUEST", 400);
  original.details = { field: "fit" };
  try {
    asVietnameseAssetError(original);
    assert.fail("must throw");
  } catch (error) {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, "BAD_REQUEST");
    assert.equal(error.status, 400);
    assert.deepEqual(error.details, { field: "fit" });
    assert.equal(error.message, assetErrorText("BAD_REQUEST"));
  }
});

test("an error shaped like an API error (a code and a status) is translated too", () => {
  const shaped = Object.assign(new Error("Invalid request body"), {
    code: "VALIDATION_ERROR",
    status: 400,
  });
  assert.throws(
    () => asVietnameseAssetError(shaped),
    (error: Error) => error.message === assetErrorText("VALIDATION_ERROR"),
  );
});

test("a network error, an unknown code and a plain error pass through untouched", () => {
  const network = new ApiError("Không kết nối được hệ thống.", "NETWORK_ERROR", 0);
  assert.throws(
    () => asVietnameseAssetError(network),
    (error) => error === network,
  );
  const plain = new Error("boom");
  assert.throws(
    () => asVietnameseAssetError(plain),
    (error) => error === plain,
  );
  assert.throws(
    () => asVietnameseAssetError("text"),
    (error) => error === "text",
  );
});
