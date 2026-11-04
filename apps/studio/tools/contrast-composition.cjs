// Shared by the rendered audit and deterministic tests. CSS group opacity is
// applied after a node's foreground/background, before its parent backdrop.
function createContrastTools() {
  const parse = (value) => {
    const srgb = value.match(/^color\(srgb\s+([^)]+)\)$/);
    if (srgb) {
      const parts = srgb[1].split(/[ /]+/).filter(Boolean).map(Number);
      return { r: parts[0] * 255, g: parts[1] * 255, b: parts[2] * 255, a: parts[3] ?? 1 };
    }
    const match = value.match(/^rgba?\(([^)]+)\)$/);
    if (!match) return null;
    const parts = match[1]
      .split(/[, /]+/)
      .filter(Boolean)
      .map(Number);
    return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
  };
  const over = (front, back) => {
    const a = front.a + back.a * (1 - front.a);
    return {
      r: a ? (front.r * front.a + back.r * back.a * (1 - front.a)) / a : 0,
      g: a ? (front.g * front.a + back.g * back.a * (1 - front.a)) / a : 0,
      b: a ? (front.b * front.a + back.b * back.a * (1 - front.a)) / a : 0,
      a,
    };
  };
  const compose = (foreground, layers) => {
    let ink = foreground;
    let paper = { r: 0, g: 0, b: 0, a: 0 };
    for (const { color, opacity = 1 } of layers) {
      ink = over(ink, color);
      paper = over(paper, color);
      ink.a *= opacity;
      paper.a *= opacity;
    }
    const canvas = { r: 255, g: 255, b: 255, a: 1 };
    return { ink: over(ink, canvas), paper: over(paper, canvas) };
  };
  const luminance = (color) =>
    ["r", "g", "b"]
      .map((key) => {
        const x = color[key] / 255;
        return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      })
      .reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) =>
    (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
  const paint = (element) => {
    const layers = [],
      manual = new Set();
    for (let node = element; node; node = node.parentElement) {
      const s = getComputedStyle(node);
      layers.push({ color: parse(s.backgroundColor), opacity: Number(s.opacity) });
      if (s.backgroundImage !== "none") manual.add("image/gradient");
      if (s.backdropFilter && s.backdropFilter !== "none") manual.add("backdrop-filter");
      if (s.filter !== "none" || s.mixBlendMode !== "normal") manual.add("filter/blend");
      for (const pseudo of ["::before", "::after"]) {
        const p = getComputedStyle(node, pseudo);
        if (p.content !== "none" && p.content !== "normal" && p.display !== "none")
          manual.add("pseudo-layer");
      }
    }
    if (layers.some((layer) => !layer.color)) manual.add("unsupported-color");
    if (manual.size) return { manual: [...manual] };
    const foreground = parse(getComputedStyle(element).color);
    if (!foreground) return { manual: ["unsupported-foreground"] };
    const pixels = compose(foreground, layers);
    return { ...pixels, contrast: ratio(pixels.ink, pixels.paper), manual: [] };
  };
  return { parse, over, compose, ratio, paint };
}
module.exports = { createContrastTools };
