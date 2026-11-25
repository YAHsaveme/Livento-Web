#!/usr/bin/env node
/**
 * Builds the Homepage film from the user-supplied "DEMO SAAS.mp4" and nothing else.
 *
 *   node tools/film/build-demo-saas.mjs [--source "<path>/DEMO SAAS.mp4"] [--check]
 *
 * - Refuses any source whose SHA-256 differs from the approved footage.
 * - Re-encodes the picture once (1080p H.264 High, faststart, single thread for repeatable output)
 *   and stream-copies the ORIGINAL AAC audio, so the soundtrack is bit-identical.
 * - Extracts the poster from the finished video (frame 0) and proves it matches that frame.
 * - Writes tools/film/demo-saas.manifest.json; Site tests compare the committed files against it.
 * - `--check` re-encodes into a temp folder and reports whether the committed bytes reproduce.
 *
 * Needs an ffmpeg with libx264 + libwebp (set FFMPEG, e.g. the repo-external _tools/ff build).
 * It never modifies or deletes the source or the historical film files.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const APPROVED_SOURCE = {
  sha256: "AF314ADD0B11BD8FA221F76C9F99FCB5F3D392EEDC9E3CD2E2ADBE3E1774A7D9",
  bytes: 54_390_119,
  durationSeconds: 53.75,
};

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, "../..");
const repo = path.resolve(site, "../..");
const filmDir = path.join(site, "public/assets/livento/film");
const VIDEO_NAME = "livento-demo-saas-homepage.mp4";
const POSTER_NAME = "livento-demo-saas-poster.webp";
const manifestFile = path.join(here, "demo-saas.manifest.json");

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const ffmpeg = process.env.FFMPEG || "ffmpeg";
const sourcePath = path.resolve(option("--source") ?? path.join(repo, "../../DEMO SAAS.mp4"));

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex").toUpperCase();
}

function run(commandArgs, { allowFail = false } = {}) {
  const result = spawnSync(ffmpeg, ["-hide_banner", ...commandArgs], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw new Error(`Không chạy được ffmpeg (${ffmpeg}): ${result.error.message}`);
  if (result.status !== 0 && !allowFail)
    throw new Error(`ffmpeg ${commandArgs.join(" ")}\n${result.stderr}`);
  return result.stdout + result.stderr;
}

function inspect(file) {
  const text = run(["-i", file], { allowFail: true });
  const duration = text.match(/Duration: (\d+):(\d+):(\d+\.\d+)/);
  const videoLine = text.split("\n").find((line) => /Stream #0:\d.*Video:/.test(line)) ?? "";
  const codec = videoLine.match(/Video: (\w+)/);
  const size = videoLine.match(/, (\d{2,5})x(\d{2,5})/);
  const fps = videoLine.match(/([\d.]+) fps/);
  const audio = text.match(/Stream #0:\d.*Audio: (\w+)[^,]*, (\d+) Hz, (\w+)/);
  if (!duration || !codec || !size || !fps || !audio)
    throw new Error(`Không đọc được thông tin ${file}:\n${text}`);
  return {
    durationSeconds: Number(
      (Number(duration[1]) * 3600 + Number(duration[2]) * 60 + Number(duration[3])).toFixed(3),
    ),
    videoCodec: codec[1],
    width: Number(size[1]),
    height: Number(size[2]),
    fps: Number(fps[1]),
    audioCodec: audio[1],
    audioSampleRate: Number(audio[2]),
    audioLayout: audio[3],
  };
}

function audioFingerprint(file) {
  const text = run(["-v", "error", "-i", file, "-map", "0:a:0", "-c", "copy", "-f", "md5", "-"]);
  return text.match(/MD5=([0-9a-f]{32})/)?.[1];
}

function ssim(first, second, graph) {
  const text = run(["-i", first, "-i", second, "-lavfi", graph, "-f", "null", "-"]);
  const value = text.match(/SSIM[^\n]*All:([0-9.]+)/);
  if (!value) throw new Error(`Không đo được SSIM:\n${text}`);
  return Number(value[1]);
}

function encodeVideo(source, target) {
  run([
    "-v",
    "error",
    "-y",
    "-i",
    source,
    "-map",
    "0:v:0",
    "-map",
    "0:a:0",
    "-map_metadata",
    "-1",
    "-fflags",
    "+bitexact",
    "-flags:v",
    "+bitexact",
    "-flags:a",
    "+bitexact",
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-crf",
    "22",
    "-maxrate",
    "5000k",
    "-bufsize",
    "10000k",
    "-profile:v",
    "high",
    "-level",
    "4.1",
    "-pix_fmt",
    "yuv420p",
    "-g",
    "48",
    "-threads",
    "1",
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    "-color_range",
    "tv",
    "-c:a",
    "copy",
    "-movflags",
    "+faststart",
    target,
  ]);
}

function extractPoster(video, target) {
  run([
    "-v",
    "error",
    "-y",
    "-i",
    video,
    "-frames:v",
    "1",
    "-vf",
    "scale=1920:1080:flags=lanczos",
    "-c:v",
    "libwebp",
    "-quality",
    "92",
    "-compression_level",
    "6",
    target,
  ]);
}

function verifyFaststart(file) {
  // moov must precede mdat so playback can begin before the whole file arrives.
  const head = readFileSync(file).subarray(0, 1_000_000);
  const moov = head.indexOf("moov");
  const mdat = head.indexOf("mdat");
  if (moov < 0 || (mdat >= 0 && mdat < moov))
    throw new Error(`${file}: moov atom không nằm trước mdat.`);
}

function sealed(file, base) {
  return {
    path: path.relative(base, file).replaceAll("\\", "/"),
    bytes: statSync(file).size,
    sha256: sha256(file),
  };
}

if (!existsSync(sourcePath)) throw new Error(`Không tìm thấy nguồn DEMO SAAS: ${sourcePath}`);
const sourceHash = sha256(sourcePath);
if (sourceHash !== APPROVED_SOURCE.sha256 || statSync(sourcePath).size !== APPROVED_SOURCE.bytes)
  throw new Error(
    `DỪNG: nguồn có SHA256 ${sourceHash}, không phải bản DEMO SAAS đã duyệt (${APPROVED_SOURCE.sha256}).`,
  );
const sourceInfo = inspect(sourcePath);
if (
  sourceInfo.width !== 1920 ||
  sourceInfo.height !== 1080 ||
  Math.abs(sourceInfo.durationSeconds - APPROVED_SOURCE.durationSeconds) > 0.05
)
  throw new Error(
    `Nguồn không đúng 1920x1080 / ${APPROVED_SOURCE.durationSeconds}s: ${JSON.stringify(sourceInfo)}`,
  );

const workDir = mkdtempSync(path.join(os.tmpdir(), "livento-demo-saas-"));
try {
  const video = path.join(workDir, VIDEO_NAME);
  const poster = path.join(workDir, POSTER_NAME);
  encodeVideo(sourcePath, video);
  run(["-v", "error", "-xerror", "-i", video, "-f", "null", "-"]); // full decode must be clean
  verifyFaststart(video);

  const info = inspect(video);
  if (
    info.videoCodec !== "h264" ||
    info.width !== 1920 ||
    info.height !== 1080 ||
    info.fps !== 24 ||
    info.audioCodec !== "aac" ||
    Math.abs(info.durationSeconds - sourceInfo.durationSeconds) > 0.05
  )
    throw new Error(`Bản xuất sai thông số: ${JSON.stringify(info)}`);
  const sourceAudio = audioFingerprint(sourcePath);
  const outputAudio = audioFingerprint(video);
  if (!sourceAudio || sourceAudio !== outputAudio)
    throw new Error("Âm thanh bản xuất không giống hệt âm thanh gốc.");
  const videoSsim = ssim(video, sourcePath, "[0:v][1:v]ssim");
  if (videoSsim < 0.99) throw new Error(`Chất lượng hình quá thấp, SSIM ${videoSsim}.`);

  extractPoster(video, poster);
  const posterSsim = ssim(
    video,
    poster,
    "[0:v]trim=end_frame=1,format=rgb24[a];[1:v]scale=1920:1080,format=rgb24[b];[a][b]ssim",
  );
  if (posterSsim < 0.97)
    throw new Error(`Poster không khớp khung hình đầu của video (SSIM ${posterSsim}).`);

  if (flag("--check")) {
    const committed = path.join(filmDir, VIDEO_NAME);
    const same = existsSync(committed) && sha256(committed) === sha256(video);
    process.stdout.write(
      `${same ? "REPRODUCIBLE" : "DIFFERENT"}: ${sha256(video)} vs committed ${existsSync(committed) ? sha256(committed) : "missing"}\n`,
    );
    process.exitCode = same ? 0 : 2;
  } else {
    mkdirSync(filmDir, { recursive: true });
    copyFileSync(video, path.join(filmDir, VIDEO_NAME));
    copyFileSync(poster, path.join(filmDir, POSTER_NAME));
    const version = run(["-version"]).split("\n")[0].trim();
    const manifest = {
      note: "Generated by tools/film/build-demo-saas.mjs from the user-supplied DEMO SAAS.mp4. Do not edit by hand.",
      source: {
        name: "DEMO SAAS.mp4",
        sha256: sourceHash,
        bytes: statSync(sourcePath).size,
        ...sourceInfo,
      },
      video: {
        ...sealed(path.join(filmDir, VIDEO_NAME), site),
        ...info,
        faststart: true,
        audioMd5MatchesSource: true,
        audioMd5: outputAudio,
        ssimVsSource: videoSsim,
      },
      poster: {
        ...sealed(path.join(filmDir, POSTER_NAME), site),
        width: 1920,
        height: 1080,
        frame: "video frame 0",
        ssimVsVideoFrame0: posterSsim,
      },
      encoder: version,
    };
    writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
    process.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`);
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
