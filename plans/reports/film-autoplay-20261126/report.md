# Homepage DEMO SAAS autoplay evidence, 2026-11-26

Baseline `c171268`. Read the owner decisions in `../OWNER_RELEASE_DECISIONS_20261126.md` relative to the repository root. The owner requires normal first-entry playback on desktop and mobile, preference and playback fallbacks, original audio for the user-started story, and no captions.

## LIVENTO

- The staged hero schedules startup after hydration using an idle callback with a 400 ms timeout or a 250 ms timer fallback. The first `play()` has both `defaultMuted` and `muted` set. The poster is eager and the video fades in over 180 ms after the playing event. Existing reduced-motion, reduced-data, Save-Data, visibility, story and explicit pause checks remain in place.
- The focused DEMO SAAS and homepage suites passed 30/30. Two older assertions were adjusted to accept the existing heading focus target and story button ref. Prettier and JavaScript syntax checks passed.
- The verifier samples actual currentTime before interaction and records the first play call's activation state, muted defaults and document readiness. It delays the window load event at 1920×1080. The other four viewports use ordinary navigation. It records inline, loop, native autoplay and preload values. Hero autoplay is initiated by gated JavaScript.
- Local Next dev and system Edge 158.0.4370.33 produced hero and story playback captures at 1920×1080, 1440×900, 768×1024, 390×844 and 375×812. The verifier reached the post-playback capture steps in all five. C: fell from 2.84 GiB to approximately 0.014 GiB free, below the owner's 1 GiB floor. The two processes were stopped before the aggregate assertions and fallback results were written. The run is partial. Captures are under `.browser-temp/livento/` on D.
- Physical Android Chrome and iOS Safari, production-build playback, LCP impact and hosting auto-deploy settings remain unverified. Repository CI configuration lists main pushes and pull requests targeting main. It does not establish hosting-provider behavior.

## Skyedge public reference

The earlier Claude attempt collected no reference evidence. System Edge launched in a fresh Playwright profile on D for LIVENTO. The disk floor prevented a new browser launch for Skyedge. Local public HTTP HEAD to `https://skyedgeai.com.vn/` returned curl error 7, connection to port 443 failed, with no response headers. The public web reader identified the page as “SkyEdge AI Solutions” with content type `text/html` and returned zero readable lines.

Desktop and mobile reference currentTime, muted/inline/loop/autoplay, poster/preload, media request metadata, container geometry, cover and layers, loading and scroll behavior remain unavailable. LIVENTO source and the partial local test establish only LIVENTO behavior. There is no observed reference delta to justify another implementation change.
