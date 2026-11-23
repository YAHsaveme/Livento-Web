import { test } from "node:test";
import assert from "node:assert/strict";
import { partRepairMessage } from "../src/features/studio-actions/partRepairMessages.ts";

test("rewrite failures give a short recovery message without exposing Runtime codes", () => {
  for (const code of [
    "part_content_rejected",
    "part_budget_unavailable",
    "part_provider_timeout",
    "part_model_budget_exhausted",
    "part_provider_unavailable",
    "unknown",
    undefined,
  ]) {
    const message = partRepairMessage(code);
    assert.match(message, /Nội dung hiện tại được giữ/);
    assert.doesNotMatch(message, /part_|unknown/);
  }
  assert.match(partRepairMessage("part_source_changed"), /tải lại/);
});
import {
  partRepairKey,
  finishPartRepair,
} from "../src/features/studio-actions/pendingPartRepair.ts";

class StorageDouble {
  values = new Map<string, string>();
  get length() {
    return this.values.size;
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null;
  }
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
}
test("pending part identity survives reload, isolates users/source and clears only when terminal", () => {
  const storage = new StorageDouble();
  const scope = ["u1", "t1", "s1", "p1", 1, "v1"] as const;
  const first = partRepairKey(scope, storage);
  assert.equal(partRepairKey([...scope], storage), first, "reload must reuse stored request");
  assert.notEqual(partRepairKey(["u2", ...scope.slice(1)], storage), first);
  assert.notEqual(partRepairKey([...scope.slice(0, 5), "v2"], storage), first);
  finishPartRepair(scope, first, storage);
  const next = partRepairKey(scope, storage);
  assert.notEqual(next, first);
  finishPartRepair(scope, first, storage);
  assert.equal(partRepairKey(scope, storage), next, "late completion must not clear newer request");
});
test("unavailable persistent storage prevents new paid dispatch identity", () => {
  const storage = new StorageDouble();
  storage.setItem = () => {
    throw new Error("storage blocked");
  };
  assert.throws(() => partRepairKey(["u", "t", "s", "p", 0, "v"], storage), /lưu.*yêu cầu/);
});

test("API SCRIPT_ codes and job codes map to short, specific messages", async () => {
  const { partErrorCode } = await import("../src/features/studio-actions/partRepairMessages.ts");
  assert.equal(partErrorCode("SCRIPT_PART_BRIEF_UNAVAILABLE"), "part_brief_unavailable");
  assert.equal(partErrorCode("part_brief_unavailable"), "part_brief_unavailable");
  assert.equal(partErrorCode("API_ERROR", "part_brief_unavailable: x"), "part_brief_unavailable");
  assert.equal(
    partRepairMessage("SCRIPT_PART_FACTS_CHANGED"),
    "Sản phẩm đã thay đổi sau khi soạn kịch bản. Giá, khuyến mãi, thông tin hoặc danh sách sản phẩm đã đổi. Bấm “Cập nhật kịch bản” để dùng thông tin mới; nội dung đã lưu được giữ lại, bạn chỉ cần kiểm tra và duyệt lại.",
  );
  assert.equal(
    partRepairMessage("SCRIPT_STALE_REVISION"),
    "Kịch bản đã được cập nhật ở nơi khác. Tải lại để tiếp tục.",
  );
  assert.equal(partRepairMessage("stale_revision"), partRepairMessage("SCRIPT_STALE_REVISION"));
});

test("a rejected rewrite tells the owner why, not only 'chưa viết lại được'", () => {
  const why = "Phần này chưa đạt vì thiếu: giá 199.000đ. Giữ bản hiện tại.";
  assert.equal(partRepairMessage("part_content_rejected", why), why);
  assert.equal(
    partRepairMessage(
      "SCRIPT_PART_GENERATION_LIMIT",
      "Phiên này đã hết lượt AI soạn lại từng phần.",
    ),
    "Phiên này đã hết lượt AI soạn lại từng phần.",
  );
  assert.match(partRepairMessage("part_model_budget_exhausted"), /hết lượt/);
});

test("refunded failure tells the owner no try was charged; old API without the field still works", async () => {
  const { partWorkflowFailure, partRepairMessage } =
    await import("../src/features/studio-actions/partRepairMessages.ts");
  const refunded = partWorkflowFailure({
    error_code: "part_content_rejected",
    quota_refunded: true,
    message: "Chưa viết lại được phần này, bạn không bị tính lượt.",
  });
  assert.match(refunded, /không bị tính lượt/);
  assert.match(refunded, /sửa tay/);
  assert.match(partWorkflowFailure({ quota_refunded: true }), /không bị tính lượt/);
  const withReason = partWorkflowFailure({
    error_code: "part_content_rejected",
    error_message: "Phần này chưa đạt vì thiếu: Chất liệu cotton. Giữ bản hiện tại.",
    quota_refunded: true,
    message: "Chưa viết lại được phần này, bạn không bị tính lượt.",
  });
  assert.match(withReason, /chưa đạt vì thiếu: Chất liệu cotton/);
  assert.match(withReason, /không bị tính lượt/);
  assert.match(
    partWorkflowFailure({ error_code: "part_facts_changed", quota_refunded: true }),
    /Sản phẩm đã thay đổi sau khi soạn kịch bản.*không bị tính lượt\.$/,
  );
  assert.doesNotMatch(
    partWorkflowFailure({ error_code: "part_model_budget_exhausted", quota_refunded: true }),
    /thử lại/,
  );
  const old = partWorkflowFailure({ error_code: "part_provider_unavailable" });
  assert.equal(old, partRepairMessage("part_provider_unavailable"));
  assert.match(partRepairMessage("SCRIPT_PART_FAILURE_LIMIT"), /Phiên này.*sửa trực tiếp nội dung/);
  assert.match(
    partRepairMessage("SCRIPT_PART_FAILURE_LIMIT", "Bạn đã thử quá nhiều."),
    /Phiên này.*sửa trực tiếp nội dung/,
  );
  assert.equal(
    partWorkflowFailure({
      error_code: "part_failure_limit",
      quota_refunded: true,
      message: "Phần này đã thử lại nhiều lần. Hãy liên hệ hỗ trợ.",
    }),
    "Phiên này đã thử tạo lại nhiều lần mà chưa được. Bạn có thể sửa trực tiếp nội dung.",
  );
});
