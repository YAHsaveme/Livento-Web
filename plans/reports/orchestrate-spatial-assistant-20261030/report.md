# Spatial assistant Tasks 1–3 execution

Scope: `docs/superpowers/plans/2026-10-30-spatial-3d-assistant-motion.md`, Tasks 1–3 only, executed inline with one source writer in the existing dirty working tree. A separate agent performed a read-only review. No Task 4, motion asset, dependency installation, external root production build, commit, push, PR, merge, or deployment. `apps/site/next-env.d.ts` was not restored or edited.

## Files changed in this wave

These are incremental changes on top of pre-existing dirty work, not ownership of each file's full HEAD diff.

1. `packages/contracts/src/assistant.ts`: optional motion source (currently null), WebP poster and decorative low-priority image/video semantics, source policy, live preference observer with cleanup.
2. `packages/contracts/src/index.ts`: export the new assistant policy functions; preserve prior exports and unrelated dirty changes.
3. `packages/contracts/styles/_assistant-presentation.scss`: shared timing, easing, scale, transform origin, depth and saturation tokens; progressive video/poster layering and reduced-motion fallback.
4. `packages/contracts/tests/assistantMotion.test.ts`: source eligibility truth table, preference changes/cleanup, token ownership and alias resolution.
5. `packages/contracts/tests/assistantAcceptance.test.ts`: acceptance rejects duplicate/unnamed launchers, broken/eager posters, unsafe future video semantics and missing/assistant LCP evidence.
6. `apps/site/components/SupportDock.tsx`: progressive media inside the existing launcher, gated by shared preferences and failure policy; retain poster until playing.
7. `apps/site/app/globals/_assistant.scss`: consume shared assistant motion/depth tokens.
8. `apps/site/tests/assistantContract.test.ts`: additive media-consumption assertions.
9. `apps/studio/src/site/support/SupportChat.tsx`: same progressive media policy, preserving existing chat/focus/visibility/reflow behavior.
10. `apps/studio/src/site/styles/site-base/_assistant.scss`: consume shared assistant motion/depth tokens.
11. `apps/studio/tests/supportAssistant.test.ts`: additive media-consumption assertions.
12. `tools/assistant-acceptance.mjs`: additive decoded-poster, single-launcher, video semantics, reduced-motion fallback and measured non-LCP assertions. Existing state, geometry, consent, Escape, focus and overflow assertions remain.
13. This report.

## RED evidence

- Task 1: `node --test --test-isolation=none packages/contracts/tests/assistantMotion.test.ts` failed 3/3: missing `media.motionSource`, missing `observeAssistantMotion`, raw per-app motion values. Only then implemented the policy and tokens.
- Task 2: Site `tests/assistantContract.test.ts` failed 1/9 and Studio `tests/supportAssistant.test.ts` failed 1/11 on missing `observeAssistantMotion` consumption. Only then wired both launchers.
- Task 3: new acceptance tests failed 2/2 because `assertAssistantMedia` did not exist. Only then implemented and integrated it.
- Additional regression: alias-resolution test failed on undefined `--lv-space-40`; replaced it and `--lv-space-20` with calculations from existing spacing tokens.
- Final review regression: zero-LCP-evidence case failed with “Missing expected exception”; required captured LCP entries before accepting non-LCP. Additional depth ownership assertion failed on remaining per-app header/status/send shadows, then centralized them.
- Final lint regression: Site ESLint rejected a synchronous media-readiness reset in an effect. Added source-contract regression assertions and observed both app tests fail, then moved reset handling into preference/media event callbacks. Both owning suites and typechecks were rerun GREEN.
- The first default Node runner attempt failed with sandbox `spawn EPERM`; this environmental failure was not counted as behavioral RED. Behavioral RED was observed using `--test-isolation=none`.

## GREEN evidence

Final post-change checks:

- Focused shared assistant suites: 16/16 pass (including 6 new motion/acceptance test cases).
- `npm test` in `apps/site`: 62/62 pass.
- `npm run test:release-ui` in `apps/studio`: 66/66 pass.
- Studio `test:unit` main Node phase, adding `--test-isolation=none`: 585/585 pass.
- Studio API phase: all 13 generated suite files pass when each runs in a separate Node process with `--test-isolation=none`. Same Vite bundling, suite list and assertions as the existing helper; only process scheduling/isolation adapted in a temporary sibling runner, now removed. The ordinary helper encountered `spawn EPERM`; a first all-in-one adaptation produced two `storage.names` failures from cross-suite shared state. Preserving a separate process per suite resolved both without source/test edits.
- `node --test --test-isolation=none packages/contracts/tests/*.test.ts packages/contracts/styles/validate.test.mjs tests/brand/current-wave.test.mjs`: 47/47 pass. Existing solid-color token contract measured 64 required pairs; this is not a rendered assistant contrast audit.
- Both `npm run typecheck` commands pass.
- Both assistant Sass entry files compile with the installed Sass JS API and an importer resolving the shared package: Site 14,791 bytes, Studio 16,442 bytes.
- `node --check tools/assistant-acceptance.mjs`: pass.
- Focused Site ESLint: `node node_modules/eslint/bin/eslint.js components/SupportDock.tsx`, exit 0 with no warnings.
- `git diff --check`: pass.

## Blockers and limits

- Both existing browser harnesses were attempted: Site `node tools/visual-check-shadow.mjs` fails at Chrome launch with `spawn EPERM`; Studio `node tools/visual-check-studio-shell.cjs` fails at Vite spawn with `spawn EPERM`. No browser assertion ran. The existing harnesses already cover 360/390/768/1024/1366/1440; no viewport list or existing assertion was weakened. Task 3 execution remains externally pending.
- Rendered accessibility, responsive geometry, actual LCP, real video decode/error and save-data transitions are not browser-verified here. Current source is null, and no fake/missing asset was introduced. Source eligibility/failure/preference handling is unit-tested; app wiring is checked by existing source-contract test conventions.
- Python/Python3/py are unavailable, so XIAS Python lint gates could not run. XIAS browser gates were not run; existing application browser harnesses are blocked as above. `UXUI_API_KEY` is absent, so enriched/pro flow evidence is unavailable; non-API UX/AI-interface review was used. No numeric UX or rendered accessibility score is claimed.
- Read-only reviewer found no material runtime issue; flagged the zero-LCP-evidence gap, now fixed with RED→GREEN. Review did not execute browsers.

## Rulings and deviations

- User scope overrides plan Tasks 4–5: do not integrate an asset, run the external root production build, restore `next-env.d.ts`, or commit. Requested owning tests/typechecks/static checks were still run.
- Shared package barrel exports are necessary for both apps to consume the new contract, extending the plan's illustrative file list by `packages/contracts/src/index.ts`.
- Keep one source writer and execute inline; a fresh read-only reviewer supplied independent context. No provider/auth configuration or metered API use.
- Browser execution is blocked, not accepted or described as passing. No production/readiness claim follows from unit tests alone.

Research: existing repository contract, tests and browser harnesses first; platform behavior checked against [MDN video reference](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/video) and [MDN saveData reference](https://developer.mozilla.org/en-US/docs/Web/API/NetworkInformation/saveData). Existing HTML media is sufficient; no additional library is needed.

Orchestration outcome: Tasks 1–2 implementation and focused verification pass; Task 3 acceptance extension passes unit verification but browser execution is blocked. Read-only review: no remaining material finding. Accepted without independent review: 0. Decision plane disabled. Credential sources were not accessed.
