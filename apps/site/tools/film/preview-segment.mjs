#!/usr/bin/env node
/**
 * Renders a short segment of the story cut to tools/film/.cache/segments/ (git-ignored).
 * Never touches the shipped videos, manifest or contract: a real export still needs render.mjs.
 *
 *   node tools/film/preview-segment.mjs 4.2 8.4 [landscape|portrait]
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { compileFilmStyles } from "./film-styles.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const [from = 4.2, to = 8.4, o = "landscape"] = process.argv.slice(2);
const FPS = 30;
const out = path.join(here, ".cache/segments");
const frames = path.join(out, `frames-${o}-${from}`);
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });

compileFilmStyles();
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: o === "portrait" ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 },
  deviceScaleFactor: o === "portrait" ? 720 / 1080 : 1,
});
await page.goto(
  `${pathToFileURL(path.join(here, "film.html")).href}?cut=story&o=${o}&avatarFrames=1020`,
);
await page.evaluate(() => window.__ready);
const total = Math.round((Number(to) - Number(from)) * FPS);
for (let i = 0; i < total; i += 1) {
  await page.evaluate((t) => window.__seek(t), Number(from) + i / FPS);
  await page.screenshot({ path: path.join(frames, `${String(i).padStart(4, "0")}.png`) });
}
await browser.close();
const file = path.join(out, `product3d-${o}-${from}s-${to}s.mp4`);
const r = spawnSync(
  process.env.FFMPEG || "ffmpeg",
  [
    "-y",
    "-v",
    "error",
    "-framerate",
    String(FPS),
    "-i",
    path.join(frames, "%04d.png"),
    "-c:v",
    "libx264",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    file,
  ],
  { encoding: "utf8" },
);
if (r.status !== 0) throw new Error(r.stderr);
console.log(`${total} frames -> ${file}`);
