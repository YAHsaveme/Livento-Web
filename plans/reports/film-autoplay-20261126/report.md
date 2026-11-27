# Homepage DEMO SAAS autoplay evidence, 2026-11-26

The owner requires first-entry desktop and mobile playback under normal browser conditions. The hero uses muted inline playback with preference and failure fallbacks. The user-started story retains original audio and native controls. Captions are outside the requested scope.

## Prior combined Web revision

The following evidence applies to `d6a28518341b39d194eca82ca5caf1cd21a18b12`, combining Studio `d7f100e03f0229bccc8aa74a4098a57cb23991b2` and film `b6cb11687e1bc5a02911b1141c91206b6fec19f9` before main advanced to PR #221.

- Both applications built. Shared contracts (94), Studio unit (1,363), Studio API client (346), Site (82), and explicit integration tests (14) passed. Structure, inbox DTO sync, formatting, and PWA passed. Site lint reported one existing warning.
- System Edge 158.0.4370.33 advanced muted inline hero playback without a user gesture in five fresh browser contexts. The 1920×1080, 1440×900, 768×1024, 390×844, and 375×812 samples advanced by about three seconds each. The verifier reported zero failures, including delayed window load, preference fallbacks, hero failure, and story retry with audio.
- This browser and build evidence is historical. Physical Android Chrome, iOS Safari, final LCP, and the final missing-asset standalone variant remain unverified.

## Public Skyedge reference

A read-only Edge retry returned HTTP 200 at 1440×900 and at the emulated Pixel 7 viewport (412×839). The centered full-viewport hero used native muted inline autoplay and loop, with no poster or preload attribute. Its currentTime advanced from 0 to 2.774 seconds on desktop and from 0 to 2.327 seconds in mobile emulation while user activation remained false. The MP4 range response was HTTP 206 and reported a 4,111,102-byte file. These observations describe one public reference run. Playback timings from separate environments cannot establish a performance comparison.
