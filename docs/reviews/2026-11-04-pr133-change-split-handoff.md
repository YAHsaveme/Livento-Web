# PR #133 UI/payment split — Codex source handoff

Scope: only `D:/Recovery_20261101/worktrees/Livento-Web-pr133-review-split-20261104`.
Starting HEAD: `f4c8a0202d12f2c0807cf2510a0e554d1b7d73e6`.
Main base: `de1b7d1058d84bd15e5aa6e4074d607bddf2220e`.
Codex is the source author. No push, merge, deployment, account/provider configuration,
secrets, original project, or other worktree writes were performed. Shared Git metadata
is outside the allowed write roots; this handoff supplies authored files and patches
for coordinator commits. Existing PR #133 and its published history are untouched.

## Concrete split artifacts

Run `node tools/prepare-pr133-split.mjs` from the worktree root after final edits.
It uses read-only Git commands and writes snapshots/patches under
`output/reviews/pr133-split/`; it never creates branches or commits.

| Review                               | PR number/status                                                                                                  | Base                    | Proposed head                        |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------ |
| (a) UI, policy, compatibility and QA | Existing draft #133 is the candidate; coordinator must replace its mixed diff additively or open a superseding PR | Main SHA above          | `ui-a.patch`; no commit SHA yet      |
| (b) Payment capabilities             | Not created                                                                                                       | Exact accepted (a) head | `payment-b.patch`; no commit SHA yet |

`manifest.json` records every changed path and SHA256 of both patches. `base/`,
`ui/`, and `payment/` contain the corresponding changed-file bytes, including assets.
The checked-in companion `2026-11-04-pr133-split-paths.json` lists all paths and their
PR ownership; the output manifest is authoritative for regenerated patch hashes.
Apply (a) to a fresh main-based review branch, then (b) to its resulting head. Never
apply both as independent main-based PRs: (b) contains only the incremental payment
delta and deliberately excludes all unrelated UI changes.

PR (b) touches exactly these eight paths:

- `apps/studio/src/customer/api.ts`
- `apps/studio/src/customer/types.ts`
- `apps/studio/src/customer/checkoutProvider.ts`
- `apps/studio/src/site/billing/CheckoutPage.tsx`
- `apps/studio/src/site/styles/site-pages.scss`
- `apps/studio/tests/customerCheckout.test.ts`
- `apps/studio/tests/checkoutProvider.test.ts`
- `apps/studio/tests/frontendMigrationContract.test.ts`

Some of these also have independent (a) hunks: checkout policy, legacy URL hardening,
legacy checkout tests, and unrelated navigation contract tests. The generated snapshots
and patches resolve that hunk split concretely. (a) restores the main legacy checkout
and API/provider signatures, adds strict HTTPS/provider/credential/port validation,
and does **not** request `/customer/payments/capabilities`. (b) introduces the typed
endpoint, provider selection, capability validation, and bounded capability loading.

## Behavior and compatibility evidence

Only actual `ApiError` HTTP 404/405 from capabilities enables the explicit legacy
PayOS mode. It does not synthesize server capabilities. Checkout remains authenticated,
with server-owned plan/price/credit and the existing idempotency chain. Returned provider
must be `payos`; URLs must be HTTPS on `payos.vn` or its DNS subdomains, without
credentials or non-443 ports. Capability-driven PayOS also retains this host restriction.
Network/timeout/401/403/429/5xx/malformed success never falls back. Explicit disabled
capabilities remain unavailable. Failed capability reads offer retry. `409 PLAN_CHANGED`
uses Vietnamese refresh/retry copy and does not rotate the pending API attempt key.

| Web/API combination   | Local evidence                                                                     | Remaining integration gate                           |
| --------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Old Web + old API     | Main legacy request contract retained; raw-response transport fixture              | Existing live acceptance is user-reported, not rerun |
| UI (a) + old API      | Materialized (a) legacy checkout/client/provider tests and Studio production build | Browser purchase path                                |
| Old Web + new API     | Same legacy request body, enveloped-response transport fixture                     | API owner staging acceptance                         |
| Payment (b) + new API | Typed capabilities, provider identity/host and idempotency tests                   | API #144 staging acceptance                          |
| Payment (b) + old API | 404/405 endpoint fixtures proceed with trusted PayOS; other failures stay closed   | Staggered deployment browser acceptance              |

Fixtures prove Web transport/policy behavior; they do not prove a real payment, webhook,
reconciliation, or credit grant. No live PayOS requests were made.

Both pricing renderers and checkout show validity, no-refund/non-cumulative policy,
and the shared approved trial text. Invalid/zero/unknown validity never invents a
duration. Marketing and SEO no longer promise a fixed 49,000 VND price. The exact
required notification `outcome` schema was read from the API owner's local OpenAPI
contract; it is mirrored, regenerated, validated, and preserved without invented outcomes.
Main's BYOK/avatar credits, comment orders, script review/approval, product intake,
analytics and notification feature code remains in the main-based split.

The eight duplicate LIVO CSS token names now have one semantic assistant owner; palette
values and duplicate detection remain intact. Mobile closed-assistant flow placement
is preserved; both launchers carry the official Asset 3 mark alongside the 3D core.
Mobile menus use opaque surfaces and explicit foreground colors. Rendered contrast
thresholds are unchanged. Pixel QA uses the page's CSP nonce and verifies that its
measurement stylesheet was accepted. Resource arrows use Lucide SVGs rather than
loosening the pictographic check. The existing 43 Prettier failures were formatted
with scoped paths; source contract tests accept formatting-equivalent quotes/whitespace.

## Local validation and limits

Final command outcomes are recorded in the companion validation report and local logs.
Patch application checks run against the materialized main/UI snapshots; (a) is also
temporarily materialized in the sole worktree for tests/build, with combined source
restored in `finally`. No second worktree writer is used.

Release-origin validation remains fail-closed with missing, unsafe or placeholder origins.
Only exact CI fixture URLs are allowed with both `CI=true` and
`LIVENTO_CI_ORIGIN_FIXTURES=1`; the workflow explicitly sets the latter. Production
must supply legitimate HTTPS API and Vite origins. Fixtures are syntax inputs and
must never be deployed as a production image.

Browser acceptance is blocked here: local loopback `fetch` returns `EACCES`, even
when Vite/Next reports ready. No 320/360/390/430/tablet/desktop rendered contrast,
axe, focus/overlay or screenshot pass is claimed. The default Next/Turbopack release
build failed creating a CSS worker process. A guarded Webpack diagnostic compiled,
type-checked and generated pages, then failed standalone filesystem packaging with
`EPERM`; this is **not** a successful release build. Gitleaks is unavailable locally,
and Docker's engine pipe is denied, so the Gitleaks gate remains unrun.

The canonical XIAS directory supplied in the work order is absent on this machine.
The local UX advisor was read and the existing design retained; no XIAS or API-enriched
flow/a11y score is claimed. Remote CI was not rerun or claimed green. The reported
GitHub billing/spending-limit blocker must be resolved by the owner so jobs can execute.

## Rollout and rollback

1. Coordinator reviews the complete path manifest, commits (a), and runs full CI,
   browser/mobile QA, secret scan and a successful Site `build:release` on an allowed runner.
   UI (a) must retain legacy PayOS checkout against the old API.
2. API owner finishes #144, including HTTP 409 `PLAN_CHANGED`, safe PayOS defaults,
   Postgres tests, staged purchase, webhook verification, reconciliation and credit grant.
   Deploy the accepted API before considering Payment (b).
3. Review/commit (b) based on accepted (a), then exercise the full staggered-deployment
   matrix in staging. Do not merge/deploy (b) until those API and Web gates pass.
4. Roll back (b) by deploying the accepted (a) artifact; it uses the legacy PayOS contract
   against either API. Preserve pending orders/idempotency state and reconcile existing
   purchases. Roll back UI only with the previously accepted Web artifact. Never roll
   back by deleting orders, credits, secrets or rewriting Git history.

This is a source/fixture handoff, not production-ready approval. PR numbers, new head
SHAs, remote CI results and staged financial acceptance remain coordinator/owner actions.
