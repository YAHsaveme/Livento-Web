# RESUME P0-FB-021 Web (written 2026-10-05; session stopped by coordinator)

Base: Web origin/main af46f1b. Worktree: D:\LiventoWorkspace\wt-021web, branch p0-fb/021-web-merchant-outcomes.
Spec read from origin/main 3afdf5b (brief 04-implementation/task-briefs/P0_FB_021_IMPLEMENTATION_BRIEF.md, sections 1-4 are authority).

## Done
- Read the brief, handoff sections 4-7, created this worktree. NO code written, NO tests written.

## In progress
- Nothing.

## Not started
- Everything: context-fencing helper + tests, pending-command persistence helper, reason/failure label tables (vi), availability state machine,
  typed adapter for GET .../outcomes and .../execution/commands/{id}, Live Credit disabled-vs-outage, components (CommandCenter/RescueControls/UsagePanel),
  flag VITE_P0_MERCHANT_OUTCOMES_ENABLED + capability merchant.outcomes.v1, Playwright visual check (copy pattern of test:visual:live-credit),
  all gates, CI worktree wt-ci021web, draft PR.

## API fixtures
- NOT available at last check: origin/p0-fb/021-api-merchant-outcomes did not exist in D:\LiventoWorkspace\Livento-API (after fetch).
- Waiting on: docs/contracts/merchant-outcomes-v1.md and testdata/merchant_outcomes_v1/ for adapter, components and the business_session_id == Studio stream session id test.
  If still late/inconsistent, message the lead; do not hand-invent DTOs.

## Next commands
  cd /d/LiventoWorkspace/wt-021web && git fetch && git merge origin/main   (if newer)
  git -C /d/LiventoWorkspace/Livento-API fetch && git show origin/p0-fb/021-api-merchant-outcomes:docs/contracts/merchant-outcomes-v1.md
  Re-audit anchors: git show origin/main:apps/studio/src/components/{CommandCenter,UsagePanel,RescueControls}.tsx, budget/LiveCreditBlock.tsx, api/runtime.ts, api/liveCredits.ts, types.ts
  cat apps/studio/package.json (scripts incl. test:unit, test:visual:live-credit)
  CI: git worktree add -b ci/p0-fb-021-web-self-hosted-exact-verification ../wt-ci021web origin/ci/p0-fb-018-web-self-hosted-exact-verification
      (switch audit step to tools/audit-high.mjs like ci.yml; pin CANDIDATE_SHA; rev-parse HEAD assert per job; add new visual script). Runner: WSL ~/actions-runner-web.

## Tests: none written.
## Deviations from brief: none yet.
## CI branch/worktree: not created.
