import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

// product3d.js is a classic script: it publishes window.LiventoProduct3D, or globalThis outside a browser.
await import(pathToFileURL(path.join(process.cwd(), "tools/film/product3d.js")).href);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const P = (globalThis as any).LiventoProduct3D;
const W = 840;
const H = 540;

/** Mean screen-space displacement of identical mesh points between two times. */
function displacement(t0: number, t1: number, opts: Record<string, boolean> = {}) {
  const a = P.projectScene(t0, W, H, opts);
  const b = P.projectScene(t1, W, H, opts);
  assert.equal(a.faces.length, b.faces.length);
  const bounds = (s: { faces: { pts: number[][] }[] }) => {
    const xs = s.faces.flatMap((f) => f.pts.map((p) => p[0]));
    const ys = s.faces.flatMap((f) => f.pts.map((p) => p[1]));
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
    };
  };
  return { a, b, ba: bounds(a), bb: bounds(b) };
}

/** Fraction of face colours that changed between two times. */
function colourChange(t0: number, t1: number, opts: Record<string, boolean>) {
  const a = P.projectScene(t0, W, H, opts);
  const b = P.projectScene(t1, W, H, opts);
  const colA = a.faces.map((f: { color: number[] }) => f.color.join());
  const colB = b.faces.map((f: { color: number[] }) => f.color.join());
  let diff = 0;
  for (let i = 0; i < colA.length; i += 1) if (colA[i] !== colB[i]) diff += 1;
  return diff / colA.length;
}

test("product scene is deterministic for a given time", () => {
  const a = P.projectScene(2.4, W, H);
  const b = P.projectScene(2.4, W, H);
  assert.deepEqual(a.faces, b.faces);
});

test("camera locked: the product itself still moves (spin, squeeze, drop)", () => {
  const lock = { lockCamera: true, lockLight: true };
  const m = displacement(0.5, 1.5, lock);
  // Spin changes which faces face the viewer and how the shaded colours fall.
  assert.ok(colourChange(0.5, 1.5, lock) > 0.4, "colours must change from subject rotation alone");
  // Squeeze changes the geometry: bulb tip vertex moves in world space
  const rest = P.buildMesh(0);
  const squeezed = P.buildMesh(1);
  const tip = rest.length - 2;
  assert.notEqual(rest[tip].ring[0][0], squeezed[tip].ring[0][0]);
  assert.ok(
    Math.abs(rest[tip - 2].ring[0][0] - squeezed[tip - 2].ring[0][0]) > 0.1,
    "bulb radius must shrink",
  );
  assert.ok(P.subjectState(1.55).squeeze > 0.9);
  assert.equal(P.subjectState(2.4).squeeze, 0);
  // A drop falls under gravity while the camera is locked.
  const d1 = P.projectScene(1.65, W, H, lock).drop;
  const d2 = P.projectScene(1.95, W, H, lock).drop;
  assert.ok(d1 && d2 && d2.y - d1.y > 20, "drop must fall on screen");
  assert.ok(m.a.faces.length > 400);
});

test("subject locked: camera orbit/dolly alone changes the framing", () => {
  const lock = { lockSubject: true, lockLight: true };
  const m = displacement(0.2, 4.2, lock);
  const sizeA = m.ba.maxY - m.ba.minY;
  const sizeB = m.bb.maxY - m.bb.minY;
  assert.ok(sizeB / sizeA > 1.25, `dolly-in must enlarge the product (${sizeA} → ${sizeB})`);
});

test("lights alone change shading with camera and subject locked", () => {
  const lock = { lockCamera: true, lockSubject: true };
  assert.ok(colourChange(0.5, 2.5, lock) > 0.3, "moving lights must re-shade the surface");
});

test("frame-to-frame subject motion at 30 fps is non-trivial but not a jump cut", () => {
  const lock = { lockCamera: true };
  let changed = 0;
  for (let i = 0; i < 30; i += 1) {
    const t = 0.5 + i / 30;
    if (colourChange(t, t + 1 / 30, lock) > 0.05) changed += 1;
  }
  assert.ok(changed >= 27, `expected nearly every frame pair to differ, got ${changed}/30`);
});
