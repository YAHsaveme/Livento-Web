# Codex execution — LIVENTO spatial assistant + confirmed regressions

You are the SOLE source-code writer for this lane. Work only in `D:\Livento Project\LIVENTO\Livento-Web`. The orchestrator is research/review only; Claude is read-only reviewer.

READ COMPLETELY BEFORE EDITING:

1. `docs/reviews/2026-10-30-premium-ui-commerce-master-spec.md`
2. `docs/superpowers/plans/2026-10-30-spatial-assistant-regression-plan.md`
3. `docs/reviews/2026-10-30-homepage-media-clarity-result.md`
4. `docs/reviews/2026-10-29-pricing-contract-research.md`
5. `D:\AI-Orchestrator\skills\ai-website-cloner-template\.agents\skills\clone-website\SKILL.md`
6. `D:\AI-Orchestrator\skills\ai-website-cloner-template\.agents\skills\clone-website\references\inspection-guide.md`
7. repo/local AGENTS instructions and relevant superpowers/TDD/verification skills.

HARD BOUNDARIES:

- Frontend only. DO NOT edit `D:\Livento Project\LIVENTO\Livento-API`.
- No commit, push, PR, merge, deploy, DNS, credential/account/billing changes.
- No dependency installation and no permission/sandbox bypass.
- Preserve every pre-existing working-tree change. Do not clean/reset/revert unrelated files. Do not touch `.tmp-ui-audit/`.
- No emoji in visible LIVENTO UI/copy.
- Do not copy Skyedge artwork, text, branding, code or exact styling values.
- Do not change pricing/payment business logic/provider selection in this lane. A dynamic-provider API contract is currently missing; report it, do not fake around it.
- Do not create package/provider/pricing/credit/validity/promotion/platform capability hard-codes.
- No browser zoom/scale hacks, fake upscaling, blanket brightness/sharpen filters, or one-viewport layout compensation.
- Do not broaden into a Homepage redesign. Keep accepted layout/media composition unless a regression test proves a defect.

EXECUTION METHOD:

- Use the plan task-by-task, TDD where practical.
- Run focused RED test before each behavior fix when feasible; then minimal GREEN implementation.
- Treat 44px minimum touch target as accessibility, not forbidden hardcoding. Replace magic layout literals with existing semantic tokens/intrinsic sizing where possible.
- Shared assistant product/copy/motion policy must have one contract owner; Site and Studio transport remain independent but consume that shared truth.
- Semantic visibility states must cover idle, active scroll, suppressed cinematic region and open. Open/user intent wins over passive suppression. Cleanup all listeners/observers.
- Studio desktop >=1024 must retain real measured reflow column. Closed Studio assistant must never create a full-width strip.
- Reduced-motion preserves all functions and removes nonessential float/parallax/scale choreography.
- Spatial appearance must remain an ORIGINAL LIVENTO treatment. Use already-authorized LIVENTO media or CSS/pseudo-element depth; do not add WebGL/Three.js merely for appearance and do not generate/copy a Skyedge asset.

CONFIRMED DEFECTS TO OWN:

- `_cinematic-home.scss` has two `padding-bottom: var(--scene-space)` references with no source declaration. Repair through semantic scene spacing, not a new arbitrary pixel value.
- Recent assistant colors collapsed panel/header depth and weakened visible error-state distinction. Restore semantic depth/error distinction with existing LIVENTO tokens.
- Cinematic SCSS has duplicated/conflicting hero secondary button state rules; consolidate one owner without redesign.
- Site/Studio duplicate the same inline `quickPrompts`; centralize shared product truth.

REQUIRED VERIFICATION:

- Site focused assistant/cinematic tests, then full Site tests.
- Studio `test:release-ui` plus relevant assistant unit tests.
- Relevant contract tests.
- root typecheck, lint, integration/brand only where changed contracts require them.
- `git diff --check`.
- browser acceptance using existing harnesses/system Chrome where available: 360,390,768,1024,1366,1440; idle/scrolling/post-idle/suppressed/open/Escape/reduced-motion; Studio desktop reflow and smaller overlay.
- If build/browser hits known sandbox `spawn EPERM`, do not weaken tests; report exact block for external orchestrator rerun.
- After all Next commands, do not knowingly leave a generated `apps/site/next-env.d.ts` diff; report if sandbox prevents clean verification.

FINAL RESPONSE MUST STATE:

- exact files changed in THIS lane;
- RED/GREEN test evidence and exit codes;
- assistant architecture/behavior achieved;
- regression repairs achieved;
- browser evidence or exact blocked gates;
- remaining risks and explicit statement that payment provider contract, Backend, commit/push/deploy were untouched.
