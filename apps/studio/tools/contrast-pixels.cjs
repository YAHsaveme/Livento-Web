// Rendered-pixel contrast for text that sits on gradients, images, pseudo layers or backdrop
// filters. The DOM compositor in contrast-composition.cjs cannot resolve those surfaces, so each
// such text line is measured against the pixels actually painted behind it: the page is rendered
// with every glyph made transparent, and the element's real foreground colour is composited over
// each sampled background pixel.
//
// Rule: a text line fails when the WORST 2% of its sampled pixels fall below WCAG 1.4.3
// (4.5:1, or 3:1 for large text). A low percentile instead of the absolute minimum ignores
// single-pixel image noise but still catches any visibly weak region of a gradient or photo.
const sharp = require("sharp");
const { createContrastTools } = require("./contrast-composition.cjs");

const tools = createContrastTools();
const HIDE_TEXT =
  "*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}";
// Kept on for BOTH frames of a paint-diff pair so floating overlays never register as text paint.
const HIDE_OVERLAYS = "[data-lv-overlay]{visibility:hidden!important}";

// Fraction of pixels inside `rect` that differ between two same-size frames. A text line that is
// really painted differs between the glyphs-visible and glyphs-hidden frames; text under an opaque
// layer, or hidden by clipping, does not. (Hit-testing cannot tell a transparent click overlay from
// real occlusion; this can.)
function paintedFraction(a, b, rect, { scale = 1, threshold = 24 } = {}) {
  const x0 = Math.max(0, Math.floor(rect.left * scale));
  const x1 = Math.min(a.width, Math.ceil(rect.right * scale));
  const y0 = Math.max(0, Math.floor(rect.top * scale));
  const rows = a.data.length / (a.width * a.channels);
  const y1 = Math.min(rows, Math.ceil(rect.bottom * scale));
  let changed = 0;
  let total = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const at = (y * a.width + x) * a.channels;
      const diff = Math.max(
        Math.abs(a.data[at] - b.data[at]),
        Math.abs(a.data[at + 1] - b.data[at + 1]),
        Math.abs(a.data[at + 2] - b.data[at + 2]),
      );
      total++;
      if (diff > threshold) changed++;
    }
  }
  return total ? changed / total : 0;
}

// image: { data, width, channels } raw pixels; rect in CSS px; scale = image.width / CSS viewport width.
function regionContrast(image, rect, foreground, { percentile = 0.02, scale = 1, step = 1 } = {}) {
  const x0 = Math.max(0, Math.floor(rect.left * scale));
  const x1 = Math.min(image.width, Math.ceil(rect.right * scale));
  const y0 = Math.max(0, Math.floor(rect.top * scale));
  const rows = image.data.length / (image.width * image.channels);
  const y1 = Math.min(rows, Math.ceil(rect.bottom * scale));
  const values = [];
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const at = (y * image.width + x) * image.channels;
      const background = { r: image.data[at], g: image.data[at + 1], b: image.data[at + 2], a: 1 };
      values.push(tools.ratio(tools.over(foreground, background), background));
    }
  }
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  return {
    min: values[0],
    worst: values[Math.min(values.length - 1, Math.floor(values.length * percentile))],
    samples: values.length,
  };
}

async function collect(page, scope) {
  if (!(await page.evaluate(() => Boolean(window.__contrast)))) {
    await page.evaluate(`window.__contrast = (${createContrastTools.toString()})();`);
  }
  return page.evaluate((scopeSelector) => {
    document
      .querySelectorAll("[data-lv-surface]")
      .forEach((element) => element.removeAttribute("data-lv-surface"));
    const visible = (element) => {
      for (let node = element; node; node = node.parentElement) {
        if (node instanceof HTMLDetailsElement && !node.open) {
          const summary = node.querySelector(":scope > summary");
          if (element !== summary && !summary?.contains(element)) return false;
        }
        if (node.hidden || node.getAttribute("aria-hidden") === "true") return false;
      }
      const box = element.getBoundingClientRect();
      return element.checkVisibility() && box.width > 0 && box.height > 0;
    };
    const items = [];
    const candidates = document.querySelectorAll(
      "h1,h2,h3,h4,h5,h6,p,li,dt,dd,label,small,strong,span,button,a,summary,legend,figcaption,td,th",
    );
    for (const element of candidates) {
      if (scopeSelector && !element.closest(scopeSelector)) continue;
      if (!element.textContent?.trim() || !visible(element)) continue;
      if ([...element.children].some((child) => visible(child) && child.textContent?.trim()))
        continue;
      if (
        element.matches(':disabled,[aria-disabled="true"]') ||
        element.closest(':disabled,[aria-disabled="true"]')
      )
        continue;
      const paint = window.__contrast.paint(element);
      if (!paint.manual.length) continue; // fully resolved by the DOM compositor already
      const style = getComputedStyle(element);
      const foreground = window.__contrast.parse(style.color);
      if (!foreground) continue;
      const size = Number.parseFloat(style.fontSize) || 16;
      const weight = Number.parseInt(style.fontWeight, 10) || 400;
      element.setAttribute("data-lv-surface", String(items.length));
      items.push({
        id: items.length,
        label: element.textContent.trim().replace(/\s+/g, " ").slice(0, 80),
        reasons: paint.manual,
        foreground,
        color: style.color,
        minimum: size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5,
      });
    }
    return items;
  }, scope || null);
}

function lineRects(page) {
  return page.evaluate(() => {
    const result = {};
    // Full-width fixed/sticky bars (site header, bottom sheets) and the shadow they cast: a line must
    // clear them by 24px or it is measured at a later scroll step.
    const bars = [];
    for (const bar of document.querySelectorAll("body *")) {
      const position = getComputedStyle(bar).position;
      if (position !== "fixed" && position !== "sticky") continue;
      const box = bar.getBoundingClientRect();
      if (box.width < innerWidth * 0.6 || box.height > innerHeight * 0.5 || box.height < 8)
        continue;
      if (
        (box.top <= 1 && box.bottom > 0) ||
        (box.bottom >= innerHeight - 1 && box.top < innerHeight)
      )
        bars.push({ bar, box });
    }
    // Floating widgets (assistant orb, toasts) cast a drop shadow far beyond their box; that halo
    // darkens whatever scrolls past and is not part of the text's own background.
    const floaters = [];
    for (const node of document.querySelectorAll("body *")) {
      if (getComputedStyle(node).position !== "fixed" || node.hasAttribute("data-lv-overlay"))
        continue;
      const box = node.getBoundingClientRect();
      if (box.width < 4 || box.height < 4 || box.width >= innerWidth * 0.6) continue;
      floaters.push({
        node,
        box: {
          left: box.left - 72,
          right: box.right + 72,
          top: box.top - 72,
          bottom: box.bottom + 72,
        },
      });
    }
    for (const element of document.querySelectorAll("[data-lv-surface]")) {
      let topInset = 0;
      let bottomInset = innerHeight;
      for (const { bar, box } of bars) {
        if (bar.contains(element)) continue; // a bar's own text is measured in place
        if (box.top <= 1) topInset = Math.max(topInset, box.bottom);
        else bottomInset = Math.min(bottomInset, box.top);
      }
      // Only rendered text boxes: selecting the whole element would also return the boxes of
      // images/icons and of display:none-adjacent siblings.
      const boxes = [];
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.data.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        boxes.push(...range.getClientRects());
      }
      // A hit-test target that paints nothing (stretched card link, click shield) hides no pixels.
      const paintsNothing = (node, x, y) => {
        if (
          !node ||
          ["IMG", "VIDEO", "CANVAS", "SVG", "PICTURE", "IFRAME"].includes(
            node.tagName.toUpperCase(),
          )
        )
          return false;
        const style = getComputedStyle(node);
        if (Number(style.opacity) === 0) return true;
        if (
          style.backgroundImage !== "none" ||
          style.boxShadow !== "none" ||
          style.backdropFilter !== "none" ||
          style.filter !== "none"
        )
          return false;
        if (
          !/^rgba\(\s*0,\s*0,\s*0,\s*0\s*\)$|^transparent$/.test(style.backgroundColor) &&
          !/ \/ 0\)$/.test(style.backgroundColor)
        )
          return false;
        if (
          ["Top", "Right", "Bottom", "Left"].some(
            (side) =>
              style["border" + side + "Style"] !== "none" &&
              parseFloat(style["border" + side + "Width"]) > 0,
          )
        )
          return false;
        for (const pseudo of ["::before", "::after"]) {
          const content = getComputedStyle(node, pseudo).content;
          if (content !== "none" && content !== "normal") return false;
        }
        if (!(node.textContent || "").trim() || node === element || element.contains(node))
          return true;
        // A transparent box with its own glyphs (e.g. a decorative "↗") hides pixels only where
        // those glyph boxes are, not across its whole layout box.
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        for (let text = walker.nextNode(); text; text = walker.nextNode()) {
          if (!text.data.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(text);
          for (const box of range.getClientRects()) {
            if (x >= box.left - 1 && x <= box.right + 1 && y >= box.top - 1 && y <= box.bottom + 1)
              return false;
          }
        }
        return true;
      };
      // 'own' = the element itself (or a relative); 'clear' = something on top that paints nothing;
      // 'blocked' = a layer that really paints over this point.
      const ownBox = element.getBoundingClientRect();
      const classify = (x, y) => {
        // A text line box can stick out a couple of px past its element (line-height < glyph box);
        // what is there belongs to the background, not to a layer covering the text.
        if (
          x < ownBox.left - 0.5 ||
          x > ownBox.right + 0.5 ||
          y < ownBox.top - 0.5 ||
          y > ownBox.bottom + 0.5
        )
          return "own";
        const top = document.elementFromPoint(
          Math.min(innerWidth - 1, Math.max(0, x)),
          Math.min(innerHeight - 1, Math.max(0, y)),
        );
        if (top && (top === element || element.contains(top) || top.contains(element)))
          return "own";
        return paintsNothing(top, x, y) ? "clear" : "blocked";
      };
      // Dense grid across the whole line box (<=12px apart, top/middle/bottom edges). A fixed header,
      // sheet or floating launcher covering ANY part of the line disqualifies it ('blocked'), and the
      // surface is measured at a later scroll step where nothing paints over it.
      const hit = (box) => {
        const columns = Math.min(60, Math.ceil(box.width / 12) + 1);
        let strict = true;
        for (let column = 0; column < columns; column++) {
          for (const fy of [0.03, 0.5, 0.97]) {
            const kind = classify(
              box.left + box.width * (column / (columns - 1 || 1)),
              box.top + box.height * fy,
            );
            if (kind === "blocked") return { strict: false, loose: false };
            if (kind === "clear") strict = false;
          }
        }
        return { strict, loose: true };
      };
      const lines = boxes
        .filter((box) => box.width > 2 && box.height > 2)
        .map((box) => {
          const owned = hit(box);
          const haloed = floaters.some(
            ({ node, box: halo }) =>
              !node.contains(element) &&
              box.left < halo.right &&
              box.right > halo.left &&
              box.top < halo.bottom &&
              box.bottom > halo.top,
          );
          if (haloed) {
            owned.strict = false;
            owned.loose = false;
          }
          return {
            left: box.left,
            right: box.right,
            top: box.top,
            bottom: box.bottom,
            inside:
              box.left >= 0 &&
              box.right <= innerWidth + 1 &&
              box.top >= topInset + (topInset ? 24 : 0) &&
              box.bottom <=
                bottomInset -
                  (bottomInset < innerHeight ? 24 : 0) +
                  (bottomInset < innerHeight ? 0 : 1),
            owned: owned.strict,
            unobstructed: owned.loose,
          };
        });
      result[element.getAttribute("data-lv-surface")] = lines;
    }
    return result;
  });
}

// Scrolls the whole document, measuring each surface the first time it is fully visible and
// unobstructed. Returns counts plus every failing and every unmeasurable surface (nothing is
// silently passed).
async function measureSurfaces(page, label, { debug, scope } = {}) {
  const surfaces = await collect(page, scope);
  const viewport = page.viewportSize();
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  const start = await page.evaluate(() => scrollY);
  await page.evaluate(
    ({ content, attribute }) => {
      const element = document.createElement("style");
      const nonce = document.querySelector("style[nonce],script[nonce]")?.nonce;
      if (nonce) element.nonce = nonce;
      element.setAttribute(attribute, "");
      element.textContent = content;
      document.head.append(element);
      if (!element.sheet) throw new Error("Contrast measurement stylesheet blocked by CSP");
    },
    { content: HIDE_OVERLAYS, attribute: "data-lv-overlay-style" },
  );
  await page.evaluate(
    ({ content, attribute }) => {
      const element = document.createElement("style");
      const nonce = document.querySelector("style[nonce],script[nonce]")?.nonce;
      if (nonce) element.nonce = nonce;
      element.setAttribute(attribute, "");
      element.textContent = content;
      document.head.append(element);
      if (!element.sheet) throw new Error("Contrast measurement stylesheet blocked by CSP");
    },
    { content: HIDE_TEXT, attribute: "data-lv-hide-text" },
  );
  // Fixed overlays that contain no measured text (floating assistant launcher, Next dev badge) are
  // not part of a scrolling text's background; hide them for the measurement frames and report them.
  const overlays = await page.evaluate(() => {
    const surfaceNodes = [...document.querySelectorAll("[data-lv-surface]")];
    const hidden = [];
    for (const element of document.querySelectorAll("body *")) {
      if (element.closest("[data-lv-overlay]")) continue;
      const fixed =
        getComputedStyle(element).position === "fixed" || element.tagName === "NEXTJS-PORTAL";
      if (
        fixed &&
        !surfaceNodes.some((node) => element.contains(node)) &&
        element.getBoundingClientRect().width > 0
      ) {
        element.setAttribute("data-lv-overlay", "");
        hidden.push(element.tagName.toLowerCase() + "." + String(element.className).slice(0, 40));
      }
    }
    return hidden;
  });
  const measured = new Map();
  await page.evaluate(() => {
    window.__lvScrollLeft = new Map(
      [...document.querySelectorAll("body *")]
        .filter((element) => element.scrollLeft > 0)
        .map((element) => [element, element.scrollLeft]),
    );
  });
  try {
    for (
      let y = 0;
      y < total + viewport.height;
      y += Math.max(120, Math.floor(viewport.height * 0.7))
    ) {
      await page.evaluate((top) => scrollTo({ top, left: 0, behavior: "instant" }), y);
      await page.waitForTimeout(90);
      const rects = await lineRects(page);
      const pending = surfaces.filter(
        (surface) =>
          !measured.has(surface.id) &&
          (rects[surface.id] || []).length &&
          rects[surface.id].every((line) => line.inside && line.owned),
      );
      if (!pending.length) continue;
      const png = await page.screenshot();
      const { data, info } = await sharp(png)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const scale = info.width / viewport.width;
      // Reject anything that moved while the screenshot was taken (scroll-linked scenes, smooth
      // scrolling, reveal transitions): rects and pixels must describe the same frame.
      const after = await lineRects(page);
      const stable = (a, b) =>
        a.length === b.length &&
        a.every((line, i) =>
          ["left", "right", "top", "bottom"].every((k) => Math.abs(line[k] - b[i][k]) < 0.5),
        );
      for (const surface of pending) {
        if (!stable(rects[surface.id], after[surface.id] || [])) continue;
        const lines = rects[surface.id].map((line) =>
          regionContrast(
            { data, width: info.width, channels: info.channels },
            line,
            surface.foreground,
            { scale, step: 1 },
          ),
        );
        const valid = lines.filter(Boolean);
        if (!valid.length) continue;
        debug?.({ surface, y, scale, lines: rects[surface.id], results: lines });
        measured.set(surface.id, {
          worst: Math.min(...valid.map((line) => line.worst)),
          min: Math.min(...valid.map((line) => line.min)),
        });
      }
    }
    // Second pass (paint-diff): for everything the hit-test pass could not claim, take a
    // glyphs-hidden / glyphs-visible frame pair per scroll step. A surface counts as painted only
    // if the pair differs under every one of its lines; then its background is read from the
    // hidden frame. Whatever never paints is reported with a reason, never counted as a pass.
    const setGlyphs = (hidden) =>
      page.evaluate((flag) => {
        document.querySelectorAll("style[data-lv-hide-text]").forEach((element) => {
          element.disabled = !flag;
        });
      }, hidden);
    const same = (a, b) =>
      a.length === b.length &&
      a.every((line, i) =>
        ["left", "right", "top", "bottom"].every((k) => Math.abs(line[k] - b[i][k]) < 0.5),
      );
    const decode = async (png) =>
      sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const pairMeasure = async (pending, rects) => {
      const hiddenFrame = await page.screenshot();
      await setGlyphs(false);
      const visibleFrame = await page.screenshot();
      await setGlyphs(true);
      const after = await lineRects(page);
      const [hiddenRaw, visibleRaw] = await Promise.all([
        decode(hiddenFrame),
        decode(visibleFrame),
      ]);
      const hiddenImage = {
        data: hiddenRaw.data,
        width: hiddenRaw.info.width,
        channels: hiddenRaw.info.channels,
      };
      const visibleImage = {
        data: visibleRaw.data,
        width: visibleRaw.info.width,
        channels: visibleRaw.info.channels,
      };
      const scale = hiddenRaw.info.width / viewport.width;
      for (const surface of pending) {
        if (!same(rects[surface.id], after[surface.id] || [])) {
          surface.moving = true;
          continue;
        }
        const painted = rects[surface.id].every(
          (line) => paintedFraction(hiddenImage, visibleImage, line, { scale }) >= 0.015,
        );
        if (!painted) {
          surface.occluded = true;
          continue;
        }
        const results = rects[surface.id]
          .map((line) => regionContrast(hiddenImage, line, surface.foreground, { scale }))
          .filter(Boolean);
        if (results.length)
          measured.set(surface.id, {
            worst: Math.min(...results.map((line) => line.worst)),
            min: Math.min(...results.map((line) => line.min)),
          });
      }
    };
    for (
      let y = 0;
      y < total + viewport.height;
      y += Math.max(120, Math.floor(viewport.height * 0.6))
    ) {
      const open = surfaces.filter((surface) => !measured.has(surface.id));
      if (!open.length) break;
      await page.evaluate((top) => scrollTo({ top, left: 0, behavior: "instant" }), y);
      await page.waitForTimeout(140);
      const rects = await lineRects(page);
      const pending = open.filter((surface) => {
        const lines = rects[surface.id] || [];
        if (lines.length) surface.seen = true;
        if (lines.length > 0 && lines.some((line) => !line.unobstructed)) surface.obstructed = true;
        return lines.length > 0 && lines.every((line) => line.inside && line.unobstructed);
      });
      if (pending.length) await pairMeasure(pending, rects);
    }
    // Third pass: whatever is still open but really rendered (columns of a horizontally scrolling
    // table, pinned scenes) is centred on both axes, together with its scroll containers, one
    // element at a time.
    for (const surface of surfaces.filter(
      (item) => !measured.has(item.id) && item.seen && !item.occluded,
    )) {
      await page.evaluate(
        (id) =>
          document
            .querySelector('[data-lv-surface="' + id + '"]')
            ?.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }),
        surface.id,
      );
      await page.waitForTimeout(200);
      const rects = await lineRects(page);
      const lines = rects[surface.id] || [];
      if (lines.length > 0 && lines.some((line) => !line.unobstructed)) surface.obstructed = true;
      if (lines.length > 0 && lines.every((line) => line.inside && line.unobstructed))
        await pairMeasure([surface], rects);
    }
  } finally {
    await page.evaluate(() => {
      document
        .querySelectorAll("style[data-lv-hide-text], style[data-lv-overlay-style]")
        .forEach((element) => element.remove());
      document
        .querySelectorAll("[data-lv-overlay]")
        .forEach((element) => element.removeAttribute("data-lv-overlay"));
      // The centring pass scrolls inner containers sideways; restore exactly what was found.
      const saved = window.__lvScrollLeft || new Map();
      document.querySelectorAll("body *").forEach((element) => {
        if (element.scrollLeft !== (saved.get(element) || 0))
          element.scrollLeft = saved.get(element) || 0;
      });
      delete window.__lvScrollLeft;
    });
    await page.evaluate((top) => scrollTo({ top, left: 0, behavior: "instant" }), start);
  }
  const failures = [];
  const unmeasured = [];
  for (const surface of surfaces) {
    const result = measured.get(surface.id);
    if (!result) {
      unmeasured.push({
        label: surface.label,
        reasons: surface.reasons,
        why: !surface.seen
          ? "no-rendered-text-box (display:none, clipped or collapsed)"
          : surface.occluded
            ? "not-painted: glyphs identical hidden vs visible (under an opaque layer / behind the open menu)"
            : surface.moving
              ? "moving-while-captured"
              : surface.obstructed
                ? "partly-or-fully-under-an-opaque-layer-at-every-position (e.g. floating assistant orb, header)"
                : "never-fully-inside-viewport-clearance",
      });
      continue;
    }
    if (result.worst < surface.minimum) {
      failures.push({
        label: surface.label,
        worst: Number(result.worst.toFixed(2)),
        min: Number(result.min.toFixed(2)),
        minimum: surface.minimum,
        color: surface.color,
        reasons: surface.reasons,
      });
    }
  }
  return {
    label,
    surfaces: surfaces.length,
    measured: measured.size,
    failures,
    unmeasured,
    overlaysHidden: overlays,
  };
}

module.exports = { regionContrast, paintedFraction, measureSurfaces, HIDE_TEXT };
