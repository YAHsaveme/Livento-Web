import assert from "node:assert/strict";
import test from "node:test";
import {
  filterWorkspaces,
  isWorkspaceUuid,
  mergeWorkspaces,
  selectedWorkspaceText,
} from "../src/features/platform-admin/workspacePicker.ts";

const id = "2734ae9b-1111-4222-8333-444455556666";
const items = [
  { id, name: "ROMAN", customers: 2 },
  { id: "aaaaaaaa-1111-4222-8333-444455556666", name: "Đại Việt", customers: 1 },
  { id: "bbbbbbbb-1111-4222-8333-444455556666", name: null, customers: 0 },
];

test("filters by name, accents, and id fragment", () => {
  assert.deepEqual(
    filterWorkspaces(items, "rom").map((w) => w.name),
    ["ROMAN"],
  );
  assert.deepEqual(
    filterWorkspaces(items, "dai viet").map((w) => w.name),
    ["Đại Việt"],
  );
  assert.deepEqual(
    filterWorkspaces(items, "2734").map((w) => w.id),
    [id],
  );
  assert.equal(filterWorkspaces(items, "").length, 3);
  assert.equal(filterWorkspaces(items, "zzz").length, 0);
});

test("uuid detection, selection text, merge dedupes", () => {
  assert.equal(isWorkspaceUuid(` ${id} `), true);
  assert.equal(isWorkspaceUuid("2734ae9b"), false);
  assert.equal(selectedWorkspaceText(id, items[0]), "Đã chọn: ROMAN (2734ae9b…)");
  assert.equal(mergeWorkspaces(items, [items[0]]).length, 3);
});
