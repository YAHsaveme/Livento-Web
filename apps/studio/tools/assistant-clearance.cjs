// Shared by the Studio and Site browser gates. A CLOSED assistant launcher must never paint over
// meaningful content (text, controls, images, video) on a phone - not at first paint and not at
// any scroll position. The mobile strategy is an in-flow dock, so besides the geometric check we
// also assert the closed dock is not a floating (fixed/sticky) layer on those viewports.
const assert = require("node:assert/strict");

function closedAssistantProbe() {
  const launcher = document.querySelector(".assistant-launcher");
  if (!launcher) return null;
  const dock = launcher.closest(".livento-assistant") ?? launcher.parentElement;
  const floating = [];
  for (let node = launcher; node && node !== document.documentElement; node = node.parentElement) {
    const position = getComputedStyle(node).position;
    if (position === "fixed" || position === "sticky")
      floating.push(
        `${node.tagName.toLowerCase()}.${String(node.className).slice(0, 40)}:${position}`,
      );
  }
  const rect = launcher.getBoundingClientRect();
  const dockRect = dock.getBoundingClientRect();
  const meaningful = (element) => {
    if (dock.contains(element) || element.contains(dock)) return false;
    const style = getComputedStyle(element);
    if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0)
      return false;
    for (let node = element; node; node = node.parentElement) {
      if (node.hidden || node.getAttribute("aria-hidden") === "true") return false;
    }
    const box = element.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return false;
    if (
      element.matches(
        "a[href],button,input,select,textarea,summary,img,video,canvas,[role='button'],[role='link']",
      )
    )
      return true;
    return [...element.childNodes].some(
      (child) => child.nodeType === 3 && child.textContent.trim().length > 0,
    );
  };
  const overlaps = (box, other) =>
    Math.min(box.right, other.right) - Math.max(box.left, other.left) > 2 &&
    Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > 2;
  const covered = [];
  for (const element of document.body.querySelectorAll("*")) {
    if (!meaningful(element)) continue;
    const box = element.getBoundingClientRect();
    if (overlaps(box, dockRect) || overlaps(box, rect)) {
      covered.push(
        (element.getAttribute("aria-label") || element.textContent || element.tagName)
          .trim()
          .replace(/\s+/g, " ")
          .slice(0, 50) +
          ` @${Math.round(box.left)},${Math.round(box.top)} ${Math.round(box.width)}x${Math.round(box.height)}`,
      );
    }
  }
  return {
    label: launcher.getAttribute("aria-label"),
    expanded: launcher.getAttribute("aria-expanded"),
    floating,
    rect: {
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    },
    dock: {
      left: Math.round(dockRect.left),
      top: Math.round(dockRect.top),
      width: Math.round(dockRect.width),
      height: Math.round(dockRect.height),
    },
    covered: covered.slice(0, 6),
    scrollY: Math.round(scrollY),
  };
}

async function assertClosedAssistantClear(page, label, { steps = 5 } = {}) {
  const height = await page.evaluate(() => innerHeight);
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  const positions = [0];
  for (let index = 1; index <= steps && index * height < total; index++)
    positions.push(index * height * 0.9);
  positions.push(Math.max(0, total - height));
  for (const y of positions) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
    await page.waitForTimeout(350);
    const probe = await page.evaluate(closedAssistantProbe);
    assert.ok(probe, `${label}: closed assistant launcher missing`);
    assert.equal(probe.expanded, "false", `${label}: assistant should start closed`);
    assert.deepEqual(
      probe.floating,
      [],
      `${label} @scroll ${probe.scrollY}: closed assistant floats over the page ${JSON.stringify(probe)}`,
    );
    assert.deepEqual(
      probe.covered,
      [],
      `${label} @scroll ${probe.scrollY}: closed assistant covers content ${JSON.stringify(probe)}`,
    );
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
}

module.exports = { assertClosedAssistantClear, closedAssistantProbe };
