# Shared design foundation

Adapted from W1b. `tokens.json` is the typed source for semantic colors, typography, spacing and motion. Generate with `node packages/contracts/styles/build-tokens.mjs`; check with `--check`. Set `data-lv-theme="dark"` on night surfaces; light is the semantic default. Existing `--livento-*` aliases remain compatible with night consumers.

Open Sans deliberately replaces the proposed Be Vietnam Pro to honor the user?s preference. The full official variable font is bundled with OFL license and SHA-256 manifest. It preserves upstream Vietnamese coverage without a runtime CDN request. It costs 533 KB uncompressed; this is an explicit tradeoff against the old three-subset 100 KB budget. No unmeasured fallback metrics or CLS claim.

Run `node --test --test-isolation=none packages/contracts/styles/validate.test.mjs`. Contrast arithmetic covers 64 solid-color text/action/status/focus/boundary pairs across both themes; it does not measure rendered contrast or accessibility.
