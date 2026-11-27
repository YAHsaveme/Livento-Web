/* LIVENTO product turntable — procedural 3D, software-rendered, pure function of time.
 *
 * A serum bottle with a squeezable dropper bulb is built as a lathe mesh and drawn onto a 2D canvas
 * with a painter's-algorithm rasteriser. Nothing is a photo: the product spins on its own axis,
 * the bulb squeezes and releases a drop (the geometry itself changes), the lights travel around
 * the bottle, and a separate camera orbits and dollies. Subject, light and camera each move on
 * their own timeline, so removing any one of them still leaves visible motion.
 *
 * Works in the browser (window.LiventoProduct3D) and in Node (module.exports) for tests.
 * Illustrative object only: no brand, price or result is depicted.
 */
(function (root) {
  "use strict";

  const TAU = Math.PI * 2;
  const SEGMENTS = 72;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, p) => a + (b - a) * p;
  const smooth = (p) => p * p * (3 - 2 * p);
  const seg = (t, a, b) => smooth(clamp((t - a) / (b - a)));

  /** Lathe profile [radius, height, material] from base to bulb tip, in bottle units (~1 = bottle radius). */
  function profile(squeeze) {
    const bulb = 1 - 0.34 * squeeze; // radius factor of the rubber bulb
    const bulbLift = 0.05 * squeeze;
    return [
      [0.0, 0.0, "glass"],
      [0.82, 0.0, "glass"],
      [1.0, 0.1, "glass"],
      [1.0, 0.18, "glass"],
      [1.0, 1.06, "label"],
      [1.0, 1.72, "label"],
      [1.0, 1.82, "glass"],
      [0.96, 2.05, "glass"],
      [0.62, 2.28, "glass"],
      [0.46, 2.4, "glass"],
      [0.5, 2.44, "collar"],
      [0.5, 2.7, "collar"],
      [0.46, 2.74, "collar"],
      [0.36 * bulb, 2.78 - bulbLift, "bulb"],
      [0.5 * bulb, 3.0 - bulbLift, "bulb"],
      [0.58 * bulb, 3.34 - bulbLift, "bulb"],
      [0.5 * bulb, 3.7 - bulbLift, "bulb"],
      [0.24 * bulb, 3.9 - bulbLift, "bulb"],
      [0.0, 3.96 - bulbLift, "bulb"],
    ];
  }

  /** Mesh vertices (rings × segments) for the current squeeze, before any rotation. */
  function buildMesh(squeeze) {
    const prof = profile(squeeze);
    return prof.map(([r, y, mat]) => ({
      mat,
      ring: Array.from({ length: SEGMENTS }, (_, i) => {
        const a = (i / SEGMENTS) * TAU;
        return [Math.cos(a) * r, y, Math.sin(a) * r];
      }),
    }));
  }

  /** Subject timeline: spin accelerates then settles, bulb squeezes twice, a drop falls after each. */
  function subjectState(t) {
    const spin = TAU * (0.35 + 1.15 * seg(t, 0, 4.6) + 0.12 * Math.sin(t * 0.9));
    const squeeze1 = seg(t, 1.2, 1.55) * (1 - seg(t, 1.55, 1.95));
    const squeeze2 = seg(t, 3.2, 3.5) * (1 - seg(t, 3.5, 3.9));
    const squeeze = Math.max(squeeze1, squeeze2);
    const dropAt = t < 3.0 ? 1.45 : 3.45;
    const fall = clamp((t - dropAt) / 0.7);
    const drop =
      t >= dropAt && fall < 1 ? { y: 3.0 - 1.18 * fall * fall, r: 0.11 * (1 - 0.35 * fall) } : null;
    return { spin, squeeze, drop, bob: Math.sin(t * 1.6) * 0.03, tilt: 0.05 * Math.sin(t * 1.1) };
  }

  /** Camera timeline: orbit + dolly + crane, always looking at the bottle's centre. */
  function cameraState(t) {
    const az = -0.55 + 1.35 * seg(t, 0, 5);
    const dist = mix(15.5, 10.8, seg(t, 0, 4.6)) + 0.25 * Math.sin(t * 0.8);
    const elev = 0.2 + 0.1 * Math.sin(t * 0.7);
    return { az, dist, elev, target: [0, 1.95, 0] };
  }

  /** Key and rim lights circle independently of both subject and camera. */
  function lightState(t) {
    const a = 0.6 + TAU * (t / 6.5);
    return {
      key: norm([Math.cos(a) * 0.9, 0.7, Math.sin(a) * 0.9 + 0.5]),
      rim: norm([-Math.cos(a * 0.7) * 0.8, 0.35, -0.9]),
    };
  }

  function norm(v) {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];

  function rotateY(p, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
  }

  const COLORS = {
    glass: [86, 150, 214],
    label: [238, 244, 250],
    collar: [43, 92, 146],
    bulb: [12, 20, 70],
  };

  /** Soft-box strips reflected in the glass; returns 0..1 brightness for a reflection direction. */
  function environment(dir, t) {
    const az = Math.atan2(dir[2], dir[0]) + t * 0.5;
    const strip = Math.max(0, Math.cos(az * 2.0)) ** 14;
    const top = Math.max(0, dir[1]) ** 2;
    return clamp(strip * 0.9 + top * 0.35);
  }

  /**
   * Projects and shades the whole scene for time t.
   * opts.lockCamera / opts.lockSubject / opts.lockLight freeze that timeline at t = 0 (used by tests
   * to prove each moves independently).
   */
  function projectScene(t, W, H, opts = {}) {
    const st = subjectState(opts.lockSubject ? 0 : t);
    const cam = cameraState(opts.lockCamera ? 0 : t);
    const lights = lightState(opts.lockLight ? 0 : t);
    const mesh = buildMesh(st.squeeze);

    const eye = [
      cam.target[0] + Math.sin(cam.az) * Math.cos(cam.elev) * cam.dist,
      cam.target[1] + Math.sin(cam.elev) * cam.dist,
      cam.target[2] + Math.cos(cam.az) * Math.cos(cam.elev) * cam.dist,
    ];
    const fwd = norm([cam.target[0] - eye[0], cam.target[1] - eye[1], cam.target[2] - eye[2]]);
    const right = norm(cross(fwd, [0, 1, 0]));
    const up = cross(right, fwd);
    const focal = H * 2.1;
    const cx = W / 2;
    const cy = H * 0.44;

    const world = (p) => {
      const q = rotateY(p, st.spin);
      // slight wobble of the whole object so the spin is not a perfect lathe
      return [q[0] + st.tilt * q[1], q[1] + st.bob, q[2]];
    };
    const view = (w) => {
      const d = [w[0] - eye[0], w[1] - eye[1], w[2] - eye[2]];
      const z = dot(d, fwd);
      return { x: cx + (dot(d, right) / z) * focal, y: cy - (dot(d, up) / z) * focal, z, d };
    };

    const faces = [];
    for (let r = 0; r < mesh.length - 1; r += 1) {
      for (let i = 0; i < SEGMENTS; i += 1) {
        const j = (i + 1) % SEGMENTS;
        const quad = [mesh[r].ring[i], mesh[r].ring[j], mesh[r + 1].ring[j], mesh[r + 1].ring[i]];
        const wq = quad.map(world);
        const v = wq.map(view);
        const n = norm(
          cross(
            [wq[1][0] - wq[0][0], wq[1][1] - wq[0][1], wq[1][2] - wq[0][2]],
            [wq[3][0] - wq[0][0], wq[3][1] - wq[0][1], wq[3][2] - wq[0][2]],
          ),
        );
        const centre = [0, 1, 2].map((k) => (wq[0][k] + wq[1][k] + wq[2][k] + wq[3][k]) / 4);
        const outward = norm([centre[0], 0, centre[2]]);
        const nn = dot(n, outward) < 0 ? [-n[0], -n[1], -n[2]] : n;
        const vd = norm([eye[0] - centre[0], eye[1] - centre[1], eye[2] - centre[2]]);
        const facing = dot(nn, vd);
        const mat =
          mesh[r + 1].mat === "glass" && mesh[r].mat === "label" ? "label" : mesh[r + 1].mat;
        const base = COLORS[mat];
        const diff = clamp(dot(nn, lights.key)) * 0.7 + clamp(dot(nn, lights.rim)) * 0.35 + 0.42;
        const h = norm([lights.key[0] + vd[0], lights.key[1] + vd[1], lights.key[2] + vd[2]]);
        const spec =
          clamp(dot(nn, h)) ** (mat === "label" ? 12 : 48) * (mat === "label" ? 0.25 : 0.9);
        const refl = [
          2 * facing * nn[0] - vd[0],
          2 * facing * nn[1] - vd[1],
          2 * facing * nn[2] - vd[2],
        ];
        const env =
          mat === "glass" || mat === "bulb"
            ? environment(norm(refl), opts.lockLight ? 0 : t) * 0.55
            : 0;
        const fres = (1 - clamp(facing)) ** 3 * 0.5;
        const lum = diff + env + fres;
        const rgb = base.map((c) =>
          Math.round(clamp(c * lum + (255 - c) * (spec + env * 0.4), 0, 255)),
        );
        faces.push({
          pts: v.map((p) => [p.x, p.y]),
          depth: (v[0].z + v[1].z + v[2].z + v[3].z) / 4,
          visible: facing > -0.05,
          color: rgb,
          mat,
        });
      }
    }
    faces.sort((a, b) => b.depth - a.depth);

    const dropWorld = st.drop ? [0, st.drop.y, 0] : null;
    const drop = dropWorld
      ? (() => {
          const p = view(dropWorld);
          return { x: p.x, y: p.y, r: Math.max(1.5, (st.drop.r * focal) / p.z), y3: st.drop.y };
        })()
      : null;
    const base = view([0, st.bob, 0]);
    return { faces, drop, st, cam, lights, base, focal, view };
  }

  /** Draws the scene (plus floor reflection and contact shadow) onto a 2D canvas context. */
  function draw(ctx, t, W, H) {
    ctx.clearRect(0, 0, W, H);
    const scene = projectScene(t, W, H);

    // floor glow and contact shadow
    const g = ctx.createRadialGradient(
      scene.base.x,
      scene.base.y,
      4,
      scene.base.x,
      scene.base.y,
      W * 0.42,
    );
    g.addColorStop(0, "rgba(94, 150, 214, 0.34)");
    g.addColorStop(1, "rgba(12, 20, 70, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const sh = (scene.focal / scene.base.z) * 1.15;
    ctx.fillStyle = "rgba(2, 6, 28, 0.55)";
    ctx.beginPath();
    ctx.ellipse(scene.base.x, scene.base.y + 4, sh, sh * 0.26, 0, 0, TAU);
    ctx.fill();

    const paint = (alpha, flip) => {
      ctx.save();
      if (flip) {
        ctx.translate(0, scene.base.y * 2 + 8);
        ctx.scale(1, -1);
      }
      ctx.globalAlpha = alpha;
      for (const f of scene.faces) {
        if (!f.visible) continue;
        ctx.fillStyle = `rgb(${f.color[0]},${f.color[1]},${f.color[2]})`;
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(f.pts[0][0], f.pts[0][1]);
        for (let k = 1; k < 4; k += 1) ctx.lineTo(f.pts[k][0], f.pts[k][1]);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    };
    // mirrored reflection fades with a clip gradient
    [
      [0, 40, 0.2],
      [40, 80, 0.1],
      [80, 110, 0.04],
    ].forEach(([from, to, alpha]) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, scene.base.y + from, W, to - from);
      ctx.clip();
      paint(alpha, true);
      ctx.restore();
    });
    paint(1, false);

    if (scene.drop) {
      ctx.fillStyle = "rgba(170, 215, 245, 0.92)";
      ctx.beginPath();
      ctx.ellipse(scene.drop.x, scene.drop.y, scene.drop.r * 0.8, scene.drop.r * 1.15, 0, 0, TAU);
      ctx.fill();
    }
    return scene;
  }

  const api = {
    SEGMENTS,
    profile,
    buildMesh,
    subjectState,
    cameraState,
    lightState,
    projectScene,
    draw,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LiventoProduct3D = api;
})(typeof window !== "undefined" ? window : globalThis);
