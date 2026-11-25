#!/usr/bin/env node
// Independently decode and measure existing exports; never encode or modify video/cache files.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, "../..");
const ffmpeg = process.env.FFMPEG || "ffmpeg";
const ffprobe = process.env.FFPROBE || "ffprobe";
function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${cmd}: ${r.error || r.stderr}`);
  return r.stdout + r.stderr;
}
function seal(file) {
  return {
    path: path.relative(site, file).replaceAll("\\", "/"),
    bytes: statSync(file).size,
    sha256: createHash("sha256").update(readFileSync(file)).digest("hex").toUpperCase(),
  };
}
const manifest = {};
for (const name of ["story-landscape", "story-portrait", "hero-landscape", "hero-portrait"]) {
  const entry = {};
  for (const ext of ["webm", "mp4"]) {
    const file = path.join(site, "public/assets/livento/film", `livento-film-${name}.${ext}`);
    const probe = JSON.parse(
      run(ffprobe, [
        "-v",
        "error",
        "-count_frames",
        "-show_streams",
        "-show_format",
        "-of",
        "json",
        file,
      ]),
    );
    const video = probe.streams.find((s) => s.codec_type === "video");
    if (!video || probe.streams.some((s) => s.codec_type === "audio"))
      throw new Error(`${file}: expected silent video`);
    run(ffmpeg, ["-v", "error", "-xerror", "-i", file, "-f", "null", "-"]);
    const last = Number(video.nb_read_frames) - 1;
    const comparison = run(ffmpeg, [
      "-hide_banner",
      "-i",
      file,
      "-filter_complex",
      `[0:v]split[a][b];[a]select='eq(n,${last})',setpts=PTS-STARTPTS[last];[b]select='eq(n,0)',setpts=PTS-STARTPTS[first];[last][first]ssim`,
      "-frames:v",
      "1",
      "-f",
      "null",
      "-",
    ]);
    const seam = comparison.match(/All:([0-9.]+)/);
    if (!seam) throw new Error(`${file}: missing seam measurement`);
    const [num, den] = video.avg_frame_rate.split("/").map(Number);
    const portrait = name.endsWith("portrait");
    const seconds = name.startsWith("hero") ? 12 : 33;
    if (
      video.width !== (portrait ? 720 : 1920) ||
      video.height !== (portrait ? 1280 : 1080) ||
      num / den !== 30 ||
      Math.abs(Number(probe.format.duration) - seconds) > 0.04 ||
      Number(video.nb_read_frames) !== seconds * 30 ||
      video.codec_name !== (ext === "mp4" ? "h264" : "vp9")
    )
      throw new Error(`${file}: unexpected encoded metadata`);
    entry.width = video.width;
    entry.height = video.height;
    entry.fps = num / den;
    entry.durationSeconds = Number(probe.format.duration);
    entry.seamSsim = Math.min(entry.seamSsim ?? 1, Number(seam[1]));
    entry[ext] = {
      ...seal(file),
      codec: video.codec_name,
      frames: Number(video.nb_read_frames),
      decoded: true,
      seamSsim: Number(seam[1]),
    };
    process.stdout.write(
      `${name}.${ext}: decoded ${video.nb_read_frames} frames, ${entry.durationSeconds}s, seam ${seam[1]}\n`,
    );
  }
  entry.poster = seal(
    path.join(site, "public/assets/livento/film", `livento-film-${name}-poster.webp`),
  );
  manifest[name] = entry;
}
writeFileSync(path.join(here, "film.manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
