import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { generate, validateTokens } from "./build-tokens.mjs";
import { contrastRows } from "./token-contract.mjs";

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const source = JSON.parse(read("tokens.json"));

test("all eight LIVO color names have one owner and duplicates still fail generation", () => {
  const tokens = [...validateTokens(source)].filter(([path]) =>
    /^(semantic|component)\./.test(path),
  );
  for (const suffix of [
    "space-black",
    "night-navy",
    "deep-navy",
    "glass-navy",
    "cobalt",
    "electric-blue",
    "luminous-blue",
    "ice",
  ]) {
    const name = `--lv-assistant-${suffix}`;
    assert.equal(
      tokens.filter(([, token]) => token.$extensions?.["livento.css"] === name).length,
      1,
      name,
    );
    const duplicate = structuredClone(source);
    duplicate.semantic.brand[`assistant-${suffix}`] = structuredClone(
      source.semantic.assistant[suffix],
    );
    assert.throws(() => generate(duplicate), /Duplicate CSS token name/);
  }
});

test("typed tokens resolve, reject missing/cyclic aliases and generate current CSS", () => {
  assert.ok(validateTokens(source).size > 100);
  assert.equal(read("tokens.scss"), generate(source));
  for (const value of ["{primitive.color.absent}", "{semantic.text.primary}"]) {
    const invalid = structuredClone(source);
    invalid.semantic.text.primary.$value = value;
    assert.throws(() => validateTokens(invalid), /Missing token|Circular alias/);
  }
});

test("both themes measure required text, action, status, focus and boundary pairs", () => {
  const rows = contrastRows(source);
  assert.ok(rows.length >= 40);
  for (const row of rows) assert.ok(row.ratio >= row.minimum, JSON.stringify(row));
  console.log(`TOKEN_CONTRAST: ${rows.length} solid-color pairs meet their thresholds`);
});

test("Plus Jakarta Sans is the primary licensed local Vietnamese-capable family", () => {
  assert.match(source.semantic.font.sans.$value, /Plus Jakarta Sans/);
  assert.match(source.semantic.font.emphasis.$value, /Plus Jakarta Sans/);
  const manifest = JSON.parse(read("fonts/manifest.json"));
  assert.equal(manifest.family, "Plus Jakarta Sans");
  assert.equal(manifest.files.length, 2);
  for (const entry of manifest.files) {
    const font = readFileSync(new URL(`fonts/${entry.path}`, import.meta.url));
    assert.equal(font.subarray(0, 4).toString("ascii"), "wOF2");
    assert.ok(font.length < 150_000);
    assert.equal(entry.sha256, createHash("sha256").update(font).digest("hex"));
  }
  assert.match(read("fonts/OFL.txt"), /SIL OPEN FONT LICENSE/);
  assert.match(read("fonts.scss"), /font-family: "Plus Jakarta Sans"/);
  assert.match(read("fonts.scss"), /font-display: swap/);
  assert.doesNotMatch(read("fonts.scss"), /https?:/);
});
