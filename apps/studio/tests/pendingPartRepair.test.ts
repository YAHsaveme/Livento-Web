import { test } from "node:test";
import assert from "node:assert/strict";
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
