# Claude final independent review — LIVENTO spatial assistant wave

Operate read-only. Do not edit files, do not commit/push/merge/deploy, do not touch Backend, credentials, DNS, billing, or dependencies.

Repo: `D:\Livento Project\LIVENTO\Livento-Web`
Branch: `fix/ui-polish-loading-transitions-20261029`
Baseline HEAD: `1ce4307`

## What to review

Review the current working-tree implementation of the spatial assistant/regression wave, not just the agent report. Read the actual diff and source. Focus on:

1. Shared assistant presentation/config ownership across Site and Studio. No duplicated business/commercial truth.
2. Visibility states: idle, scrolling, suppressed-region, open; open intent must win; scroll-idle must restore; dynamic suppression regions must register/unregister; cleanup must be correct.
3. Accessibility: launcher remains keyboard reachable while passively hidden; focus-visible must reveal immediately/full opacity; Escape restores launcher focus; reduced-motion preserves function.
4. Geometry: Site safe-area/consent bounds, no legacy 92/116/132/104 viewport compensation; Studio closed state launcher-footprint only; desktop open state retains measured side-column reflow; no content overlap or horizontal overflow.
5. Cinematic regression repair: no undefined `--scene-space`; no duplicate conflicting hero secondary action state owner.
6. Harness correctness: Site visual harness defaults to `http://localhost:4180` but still accepts `LIVENTO_VISUAL_BASE_URL`; do not treat the prior `127.0.0.1` hydration failure as product behavior.
7. UTF-8/product truth: Vietnamese copy intact; no emoji; no invented pricing/provider/platform claims.
8. `apps/site/next-env.d.ts` must have zero final diff.
9. Check for accidental scope creep or regression caused by this wave. Do not reopen accepted unrelated UI without concrete evidence.

## Fresh external evidence already produced by orchestrator

Treat these as evidence to verify against source, not as a substitute for reading it:

- `npm run build` outside Codex sandbox: PASS. Studio Vite/PWA build PASS; Next 16.4.2 compile/typecheck/static generation 13/13 PASS. Existing Studio chunk-size warning only (~570 kB App).
- Site browser harness with system Chrome and its new default localhost origin: `Next shadow visual checks passed: 6/6`.
- Studio system-Chrome harness: `Studio shell visual checks passed: 390/768/1000/1280/1440; long-page and independent navigation scroll at 1280x800 and 1440x900.`
- Site tests: 57/57 PASS.
- Studio release UI: 58/58 PASS.
- Contracts: 29/29 PASS.
- Root typecheck: PASS.
- `git diff --check`: PASS.
- Final `git diff --exit-code -- apps/site/next-env.d.ts`: PASS after generated-file cleanup; do not run Next build during this review because it regenerates the file.
- Byte-level UTF-8 check showed actual Vietnamese characters intact; PowerShell mojibake was console display only.

## Known out-of-scope blockers — do not fake a pass for them

These remain separate and must be mentioned only if the current assistant wave incorrectly claims to solve them:

- Dynamic payment-provider contract is missing: frontend must not replace `CHECKOUT_PROVIDER="payos"` with another default/fake dynamic rule. Backend is read-only in this task.
- Production payment still requires real staging/production secrets, webhook, redirect/result-route and credit-grant verification.
- Prior audit found pricing CTA/build-origin and payment result-route/cutover risks; this wave intentionally did not solve payment.

## Output contract

Return exactly one verdict header: `PASS` or `CHANGES REQUIRED`.

If PASS: give a concise rationale plus any explicitly non-blocking residual risks.

If CHANGES REQUIRED: list only concrete defects. Each defect must include severity P0/P1/P2, exact file/selector/function, viewport/state or trigger, observed behavior, expected behavior, and evidence from the actual source/diff. Separate tooling limitations from product defects. Do not propose broad redesigns or subjective taste changes.
