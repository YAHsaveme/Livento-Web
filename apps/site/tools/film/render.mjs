#!/usr/bin/env node
/**
 * Renders the LIVENTO homepage films from film.html, frame by frame, and encodes them.
 *
 *   node apps/site/tools/film/render.mjs [--only story-landscape,hero-portrait] [--reuse-frames]
 *
 * Requirements (not committed): a full ffmpeg/ffprobe build with libx264, libvpx-vp9 and libwebp.
 * Point FFMPEG / FFPROBE at them, e.g. after `npm i ffmpeg-static ffprobe-static` in a tools folder.
 * Chromium comes from the Site's @playwright/test devDependency.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { compileFilmStyles } from "./film-styles.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(here, "../..");
const repoRoot = path.resolve(siteRoot, "../..");
const cache = path.join(here, ".cache");
const outDir = path.join(siteRoot, "public/assets/livento/film");
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const FFPROBE = process.env.FFPROBE || "ffprobe";
const FPS = 30;
const LOOP_BLEND = 0.8; // seconds rendered past the hero loop and cross-faded over its head

/** Output variants. `budget` is the byte ceiling per file; CRF steps up until it fits. */
const VARIANTS = {
  "story-landscape": {
    cut: "story",
    o: "landscape",
    out: [1920, 1080],
    posterAt: 21.6,
    budget: 4_000_000,
    crf: { mp4: 27, webm: 38 },
  },
  "story-portrait": {
    cut: "story",
    o: "portrait",
    out: [720, 1280],
    posterAt: 21.6,
    budget: 2_500_000,
    crf: { mp4: 27, webm: 38 },
  },
  "hero-landscape": {
    cut: "hero",
    o: "landscape",
    out: [1920, 1080],
    posterAt: 5.2,
    budget: 2_200_000,
    crf: { mp4: 27, webm: 38 },
  },
  "hero-portrait": {
    cut: "hero",
    o: "portrait",
    out: [720, 1280],
    posterAt: 5.2,
    budget: 1_400_000,
    crf: { mp4: 27, webm: 38 },
  },
};

const args = process.argv.slice(2);
const only = args.includes("--only")
  ? args[args.indexOf("--only") + 1].split(",")
  : Object.keys(VARIANTS);
const reuseFrames = args.includes("--reuse-frames");
const preview = args.includes("--preview")
  ? args[args.indexOf("--preview") + 1].split(",").map(Number)
  : null;

function run(cmd, cmdArgs, { capture = false } = {}) {
  const result = spawnSync(cmd, cmdArgs, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) {
    throw new Error(
      `${path.basename(cmd)} failed (${result.status}):\n${(result.stderr || "").slice(-3000)}`,
    );
  }
  return capture ? `${result.stdout}${result.stderr}` : "";
}

const sha256 = (file) =>
  createHash("sha256").update(readFileSync(file)).digest("hex").toUpperCase();

/** Extracts the Trúc Ly preset presenter (VP9 with alpha) as RGBA PNG frames at the film rate. */
function prepareAvatar(seconds) {
  const dir = path.join(cache, "avatar");
  const wanted = Math.ceil(seconds * FPS);
  if (existsSync(dir) && readdirSync(dir).length >= wanted) return readdirSync(dir).length;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const source = path.join(
    repoRoot,
    "apps/studio/assets/avatar/dual-hosts/truc-ly-transparent.webm",
  );
  run(FFMPEG, [
    "-hide_banner",
    "-v",
    "error",
    "-c:v",
    "libvpx-vp9",
    "-i",
    source,
    "-t",
    String(seconds),
    "-vf",
    `fps=${FPS}`,
    "-pix_fmt",
    "rgba",
    path.join(dir, "f%04d.png"),
  ]);
  return readdirSync(dir).length;
}

async function renderFrames(browser, name, variant, avatarFrames) {
  const dir = path.join(cache, "frames", name);
  const page = await browser.newPage({
    viewport:
      variant.o === "portrait" ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 },
    deviceScaleFactor: variant.out[0] / (variant.o === "portrait" ? 1080 : 1920),
  });
  const url = `${pathToFileURL(path.join(here, "film.html")).href}?cut=${variant.cut}&o=${variant.o}&avatarFrames=${avatarFrames}`;
  await page.goto(url);
  const film = await page.evaluate(() => window.__ready);
  if (preview) {
    mkdirSync(path.join(cache, "preview"), { recursive: true });
    for (const t of preview) {
      await page.evaluate((seconds) => window.__seek(seconds), t);
      await page.screenshot({
        path: path.join(cache, "preview", `${name}-${t.toFixed(1)}.png`),
        type: "png",
      });
    }
    await page.close();
    return null;
  }
  const seconds = film.duration + (variant.cut === "hero" ? LOOP_BLEND : 0);
  const total = Math.round(seconds * FPS);
  if (reuseFrames && existsSync(dir) && readdirSync(dir).length === total) {
    await page.close();
    return { film, total, dir };
  }
  // The newest two frames may be incomplete after interruption. Re-render them in place while
  // preserving the rest of the cache, instead of deleting cached files before resuming.
  const retryFrames = new Set(
    reuseFrames && existsSync(dir) ? readdirSync(dir).sort().slice(-2) : [],
  );
  if (!reuseFrames) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const started = process.hrtime.bigint();
  for (let i = 0; i < total; i += 1) {
    const frame = path.join(dir, `${String(i).padStart(5, "0")}.png`);
    if (reuseFrames && existsSync(frame) && !retryFrames.has(path.basename(frame))) continue;
    await page.evaluate((t) => window.__seek(t), i / FPS);
    await page.screenshot({
      path: path.join(dir, `${String(i).padStart(5, "0")}.png`),
      type: "png",
      timeout: 120_000,
    });
    if (i % 150 === 0) process.stdout.write(`  ${name}: frame ${i}/${total}\n`);
  }
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  process.stdout.write(`  ${name}: ${total} frames in ${(ms / 1000).toFixed(1)} s\n`);
  await page.close();
  return { film, total, dir };
}

function inputArgs(dir) {
  return ["-framerate", String(FPS), "-i", path.join(dir, "%05d.png")];
}

function filterFor(variant, duration) {
  if (variant.cut !== "hero") return ["-vf", "format=yuv420p"];
  // Seamless loop: the frames rendered past the loop end are cross-faded over its first frames.
  return [
    "-filter_complex",
    `[0:v]split[a][b];[a]trim=start=${duration}:end=${duration + LOOP_BLEND},setpts=PTS-STARTPTS[tail];` +
      `[b]trim=start=0:end=${duration},setpts=PTS-STARTPTS[main];` +
      `[tail][main]xfade=transition=fade:duration=${LOOP_BLEND}:offset=0,format=yuv420p[v]`,
    "-map",
    "[v]",
  ];
}

function encode(name, variant, frames, duration) {
  const base = `livento-film-${name}`;
  const files = {};
  const tmp = path.join(cache, "pass");
  mkdirSync(tmp, { recursive: true });
  for (const kind of ["webm", "mp4"]) {
    let crf = variant.crf[kind];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const file = path.join(outDir, `${base}.${kind}`);
      const common = [
        "-hide_banner",
        "-v",
        "error",
        "-y",
        ...inputArgs(frames.dir),
        ...filterFor(variant, duration),
        "-r",
        String(FPS),
        "-an",
        "-g",
        String(FPS * 2),
        "-keyint_min",
        String(FPS * 2),
      ];
      if (kind === "mp4") {
        run(FFMPEG, [
          ...common,
          "-c:v",
          "libx264",
          "-preset",
          "veryslow",
          "-crf",
          String(crf),
          "-profile:v",
          "high",
          "-sc_threshold",
          "0",
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart",
          file,
        ]);
      } else {
        const vp9 = [
          "-c:v",
          "libvpx-vp9",
          "-b:v",
          "0",
          "-crf",
          String(crf),
          "-row-mt",
          "1",
          "-tile-columns",
          "2",
          "-deadline",
          "good",
          "-cpu-used",
          "1",
          "-pix_fmt",
          "yuv420p",
          "-passlogfile",
          path.join(tmp, name),
        ];
        run(FFMPEG, [
          ...common,
          ...vp9,
          "-pass",
          "1",
          "-f",
          "null",
          process.platform === "win32" ? "NUL" : "/dev/null",
        ]);
        run(FFMPEG, [...common, ...vp9, "-pass", "2", file]);
      }
      const bytes = statSync(file).size;
      process.stdout.write(`  ${base}.${kind}: crf ${crf} → ${(bytes / 1e6).toFixed(2)} MB\n`);
      if (bytes <= variant.budget) {
        files[kind] = { file, bytes, crf };
        break;
      }
      crf += 2;
      if (attempt === 5) throw new Error(`${base}.${kind} cannot meet ${variant.budget} bytes`);
    }
  }
  const poster = path.join(outDir, `${base}-poster.webp`);
  const posterFrame = path.join(
    frames.dir,
    `${String(Math.round(variant.posterAt * FPS)).padStart(5, "0")}.png`,
  );
  run(FFMPEG, [
    "-hide_banner",
    "-v",
    "error",
    "-y",
    "-i",
    posterFrame,
    "-c:v",
    "libwebp",
    "-quality",
    "82",
    "-compression_level",
    "6",
    poster,
  ]);
  files.poster = { file: poster, bytes: statSync(poster).size };
  return files;
}

function seamSsim(file) {
  // Compares the last decoded frame with the first: 1.0 means an invisible loop seam.
  const probe = run(
    FFPROBE,
    [
      "-v",
      "error",
      "-count_frames",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=nb_read_frames",
      "-of",
      "csv=p=0",
      file,
    ],
    { capture: true },
  );
  const count = Number.parseInt(probe.trim(), 10);
  const out = run(
    FFMPEG,
    [
      "-hide_banner",
      "-i",
      file,
      "-i",
      file,
      "-filter_complex",
      `[0:v]select=eq(n\\,${count - 1}),setpts=PTS-STARTPTS[last];[1:v]select=eq(n\\,0),setpts=PTS-STARTPTS[first];[last][first]ssim`,
      "-frames:v",
      "1",
      "-f",
      "null",
      "-",
    ],
    { capture: true },
  );
  const match = out.match(/All:([0-9.]+)/);
  return match ? Number(match[1]) : null;
}

async function main() {
  compileFilmStyles();
  mkdirSync(outDir, { recursive: true });
  const avatarFrames = prepareAvatar(34);
  process.stdout.write(`avatar frames: ${avatarFrames}\n`);
  const browser = await chromium.launch();
  const manifest = {};
  try {
    for (const name of only) {
      const variant = VARIANTS[name];
      if (!variant) throw new Error(`Unknown variant ${name}`);
      process.stdout.write(`${name}\n`);
      const frames = await renderFrames(browser, name, variant, avatarFrames);
      if (!frames) continue;
      const files = encode(name, variant, frames, frames.film.duration);
      manifest[name] = {
        width: variant.out[0],
        height: variant.out[1],
        fps: FPS,
        durationSeconds: frames.film.duration,
        seamSsim: seamSsim(files.webm.file),
        webm: {
          path: path.relative(siteRoot, files.webm.file).replaceAll("\\", "/"),
          bytes: files.webm.bytes,
          crf: files.webm.crf,
          sha256: sha256(files.webm.file),
        },
        mp4: {
          path: path.relative(siteRoot, files.mp4.file).replaceAll("\\", "/"),
          bytes: files.mp4.bytes,
          crf: files.mp4.crf,
          sha256: sha256(files.mp4.file),
        },
        poster: {
          path: path.relative(siteRoot, files.poster.file).replaceAll("\\", "/"),
          bytes: files.poster.bytes,
          sha256: sha256(files.poster.file),
        },
      };
    }
  } finally {
    await browser.close();
  }
  if (preview) return;
  const manifestPath = path.join(here, "film.manifest.json");
  const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
  writeFileSync(manifestPath, `${JSON.stringify({ ...previous, ...manifest }, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`);
}

await main();
