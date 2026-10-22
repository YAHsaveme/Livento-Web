import assert from "node:assert/strict";
import test from "node:test";
import { csvCell } from "../src/customer/exportData";

test("finance CSV neutralizes spreadsheet formulas and keeps quoted multiline names in one cell", () => {
  assert.equal(
    csvCell('=HYPERLINK("https://invalid.test")'),
    '"\'=HYPERLINK(""https://invalid.test"")"',
  );
  assert.equal(csvCell("  @SUM(1,2)"), '"\'  @SUM(1,2)"');
  assert.equal(csvCell('Gói "Đặc biệt",\nDòng hai'), '"Gói ""Đặc biệt"",\nDòng hai"');
  assert.equal(csvCell(49000), '"49000"');
  assert.equal(csvCell(null), '""');
});
