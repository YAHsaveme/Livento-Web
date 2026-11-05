const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createContrastTools } = require("./contrast-composition.cjs");
const { compose, parse, ratio } = createContrastTools();
test("foreground alpha composites into the actual background", () => {
  const { ink, paper } = compose(parse("rgba(0, 0, 0, 0.5)"), [
    { color: parse("rgb(255, 255, 255)") },
  ]);
  assert.equal(ink.r, 127.5);
  assert.ok(ratio(ink, paper) < 4.5);
});
test("translucent backgrounds compose through every ancestor", () => {
  const { paper } = compose(parse("rgb(255, 255, 255)"), [
    { color: parse("rgba(255, 0, 0, 0.5)") },
    { color: parse("rgba(0, 0, 255, 0.5)") },
    { color: parse("rgb(0, 0, 0)") },
  ]);
  assert.deepEqual(paper, { r: 127.5, g: 0, b: 63.75, a: 1 });
});
test("ancestor opacity applies to its complete painted group", () => {
  const { ink, paper } = compose(parse("rgb(255, 255, 255)"), [
    { color: parse("rgb(0, 0, 0)"), opacity: 0.5 },
    { color: parse("rgb(255, 255, 255)") },
  ]);
  assert.equal(ink.r, 255);
  assert.equal(paper.r, 127.5);
  assert.ok(ratio(ink, paper) < 4.5);
});
test("nested opacity compounds and transparent canvas is white", () => {
  const { ink, paper } = compose(parse("rgb(0, 0, 0)"), [
    { color: parse("rgba(0, 0, 0, 0)"), opacity: 0.5 },
    { color: parse("rgba(0, 0, 0, 0)"), opacity: 0.5 },
  ]);
  assert.equal(ink.r, 191.25);
  assert.equal(paper.r, 255);
});
