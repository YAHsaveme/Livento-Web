# LIVENTO homepage films

> **Current Homepage film (2026-11-24): the user-supplied `DEMO SAAS.mp4` only.** One MP4
> (`public/assets/livento/film/livento-demo-saas-homepage.mp4`, 1080p H.264 + the original AAC audio)
> and one poster feed both the muted hero loop and the click-to-play story player. Build it with
> `FFMPEG=<ffmpeg> node tools/film/build-demo-saas.mjs` (refuses any source whose SHA-256 is not
> the approved one, writes `demo-saas.manifest.json`); check it in a real browser with
> `node tools/film/verify-homepage.mjs <url> <out-dir>`. There is **no fallback film**: a deployment
> without these files shows a still placeholder. Everything below describes the older
> motion-graphics films; their binaries are kept on disk **unused** and nothing the Homepage ships
> may reference them.

Source for the two films on the Site homepage. They replace the earlier
"cinematic" loops, which were cross-faded AI still images with a slow zoom
(about one visibly new frame in eight) and unreadable fake UI.

| Contract id                | Cut     | Length         | Where                        |
| -------------------------- | ------- | -------------- | ---------------------------- |
| `hero-cinematic`           | `hero`  | 12 s, seamless | Behind the homepage headline |
| `product-studio-cinematic` | `story` | 33 s, loops    | Scene 03 (`#san-khau-ai`)    |

Each cut has a landscape rendition (1920×1080) and a portrait rendition
(720×1280, used at `max-width: 767px`), each as VP9 WebM and H.264 MP4, plus a
WebP poster. No audio track. Sizes, hashes and CRF values are recorded in
`film.manifest.json` and mirrored in `packages/contracts/src/visualMedia.ts`.

## How it is made

- `film.html` + `film.scss` + `film.js` are an original motion-graphics
  composition: animated Studio UI (product picking, a script being typed and
  approved, a 9:16 stage being assembled, Facebook Live going on air, comments
  such as “Chốt A12 x2”, comment filtering, the session monitor), kinetic
  Vietnamese typography, a camera that drifts and pushes, and a periodic
  background field.
- The AI host on the stage is real footage of the Studio preset presenter
  **Trúc Ly** (`apps/studio/assets/avatar/dual-hosts/truc-ly-transparent.webm`,
  VP9 with alpha), decoded to RGBA frames and composited per frame.
- Every property is a pure function of time. `window.__seek(t)` sets the whole
  scene for second `t`; there is no wall-clock, `requestAnimationFrame`, CSS
  animation or randomness, so renders are repeatable.
- `render.mjs` opens the page in Chromium (the Site's `@playwright/test`),
  seeks every 1/30 s, screenshots each frame and encodes:
  - MP4: libx264 `veryslow`, CRF, High profile, `yuv420p`, 2 s GOP,
    `+faststart`, no audio.
  - WebM: libvpx-vp9 two-pass constrained quality, 2 s GOP, no audio.
  - CRF steps up automatically until a file fits its byte budget.
  - The hero renders 0.8 s past its end and cross-fades that tail over its
    head, so the loop has no seam even though the presenter footage is not
    periodic. `seamSsim` measures the last→first frame similarity.

All imagery is illustrative: products and stage backgrounds come from the
approved Site visuals, the viewers and comments are invented, and the film shows
no prices, results or statistics. The film says “Hình ảnh minh họa” on screen,
and the homepage repeats its message as real text (`.host-stage__film-note`).

## Re-rendering

You need a full ffmpeg/ffprobe build with libx264, libvpx-vp9 and libwebp. Do
not commit binaries; install them outside the repository, for example:

```sh
mkdir -p ../_tools/ff && cd ../_tools/ff && npm i ffmpeg-static ffprobe-static
export FFMPEG=$PWD/node_modules/ffmpeg-static/ffmpeg.exe
export FFPROBE=$PWD/node_modules/ffprobe-static/bin/win32/x64/ffprobe.exe
```

Then, from `apps/site`:

```sh
node tools/film/render.mjs                                   # all four renditions
node tools/film/render.mjs --only hero-landscape             # one rendition
node tools/film/render.mjs --only hero-landscape,hero-portrait --reuse-frames # resume without deleting frames
node tools/film/render.mjs --only story-portrait --preview 12.4,22.5   # stills only
```

Frames and avatar cells are written to `tools/film/.cache/` (git-ignored).
After rendering finishes, run these sequentially with the same `FFMPEG` and `FFPROBE`:

```sh
node tools/film/verify-files.mjs
node tools/film/sync-contract.mjs
```

Verification fully decodes all eight videos, checks codec, dimensions, frame rate,
frame count, duration and absence of audio, measures the loop seam and seals each
video/poster hash and size in `film.manifest.json`. Synchronization generates
`packages/contracts/src/filmManifest.ts`; it refuses unverified manifest entries.
The contract tests check every shipped source and poster against that data.
Keep old exports and logs until playback/integration acceptance is complete.

To preview interactively, open
`film.html?cut=story&o=landscape&avatarFrames=1020` from a file URL and call
`__seek(20)` in the console.
