const { test } = require("node:test");
const assert = require("node:assert/strict");
const { regionContrast } = require("./contrast-pixels.cjs");

// width x height RGB buffer; paint(x, y) -> [r, g, b]
function image(width, height, paint) {
  const data = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [r, g, b] = paint(x, y);
      data.set([r, g, b], (y * width + x) * 3);
    }
  return { data, width, channels: 3 };
}
const white = { r: 255, g: 255, b: 255, a: 1 };
const box = { left: 0, top: 0, right: 20, bottom: 10 };

test("white text on solid black measures the full 21:1", () => {
  const result = regionContrast(
    image(20, 10, () => [0, 0, 0]),
    box,
    white,
  );
  assert.ok(Math.abs(result.worst - 21) < 0.01);
});

test("a gradient that turns light under the text is caught by its weakest region", () => {
  // Left half black, right half near-white: white text is unreadable on the right.
  const result = regionContrast(
    image(20, 10, (x) => (x < 10 ? [0, 0, 0] : [240, 240, 240])),
    box,
    white,
  );
  assert.ok(result.min < 1.2, `min ${result.min}`);
  assert.ok(result.worst < 4.5, "half-light background must fail the 4.5:1 rule");
});

test("isolated noise pixels do not fail otherwise good text, a weak region does", () => {
  const noisy = image(40, 25, (x, y) => (x === 3 && y === 3 ? [250, 250, 250] : [0, 0, 0]));
  const result = regionContrast(noisy, { left: 0, top: 0, right: 40, bottom: 25 }, white);
  assert.ok(result.min < 1.2, "the stray pixel is still reported as the minimum");
  assert.ok(result.worst > 20, "but the worst-2% rule ignores one pixel in a thousand");
});

test("translucent foreground is composited over each background pixel", () => {
  const half = { r: 255, g: 255, b: 255, a: 0.5 };
  const result = regionContrast(
    image(20, 10, () => [0, 0, 0]),
    box,
    half,
  );
  assert.ok(result.worst < 21 && result.worst > 4, `half-alpha white on black ${result.worst}`);
});

test("device pixel scale maps CSS rects onto the screenshot", () => {
  // 2x screenshot: only the left 20 device px (10 CSS px) are black.
  const result = regionContrast(
    image(40, 20, (x) => (x < 20 ? [0, 0, 0] : [255, 255, 255])),
    { left: 0, top: 0, right: 10, bottom: 10 },
    white,
    { scale: 2 },
  );
  assert.ok(Math.abs(result.worst - 21) < 0.01);
});
