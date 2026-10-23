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
    assert.match(message, /giữ bản hiện tại/);
    assert.match(message, /sửa tay hoặc thử lại/);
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
