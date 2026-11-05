# LIVENTO Spatial Assistant + Regression Repair Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans task-by-task. Codex is the sole source-code writer; Claude reviews read-only.

**Goal:** Repair confirmed UI regressions and replace the duplicated flat assistant presentation with one original, responsive, semantic LIVENTO spatial-assistant system without changing support transport or Backend.

**Architecture:** Shared assistant product/content/motion configuration lives in `@livento/web-contract`; Site and Studio retain their existing transport adapters but consume the same presentation contract. Visibility is a semantic React state derived from scroll activity and explicitly tagged suppression regions; CSS renders state using semantic tokens. Studio desktop keeps measured side-column reflow; Site and mobile/tablet remain bounded floating surfaces.

**Tech Stack:** React 19, Next 16 Site, Vite Studio, TypeScript, SCSS design tokens, ResizeObserver/IntersectionObserver/scroll events, Node tests, Playwright/system Chrome.

**Spec:** `docs/reviews/2026-10-30-premium-ui-commerce-master-spec.md`

## Global Constraints

- Frontend only; do not edit `Livento-API`.
- No commit/push/PR/merge/deploy/DNS/credentials/dependency installation.
- Preserve all existing worktree changes and `.tmp-ui-audit/`.
- No emoji.
- No fixed package/provider/business facts or viewport compensation hacks.
- Do not copy Skyedge artwork/copy/CSS values. Use its measured behavior only as interaction evidence.
- Reduced-motion must preserve function and remove nonessential spatial motion.
- System Chrome is `C:\Program Files (x86)\Google\Chrome\Application\chrome.exe` when a harness supports an executable path.

## Review Focus

- Scroll bursts and keyboard scroll must not leave launcher permanently hidden.
- Open assistant must never be suppressed by a cinematic-region rule; user intent wins while open.
- Mobile safe-area + analytics consent must not overlap assistant/composer.
- Studio desktop open/close must reserve/release the measured column without content jump or horizontal overflow.
- Shared prompts/copy must not introduce commercial claims absent from current product truth.

---

### Task 1: Lock regressions before visual redesign

**Files:**

- Modify: `apps/site/tests/assistantContract.test.ts`
- Modify: `apps/studio/tests/supportAssistant.test.ts`
- Modify: `packages/contracts/tests/visualMedia.test.ts` only if needed for spatial asset registry assertions
- Modify: `apps/site/tests/homepageCinematic.test.ts` for scene-spacing regression

**Interfaces:**

- Consumes: existing CSS/assistant markup.
- Produces: failing tests for undefined `--scene-space`, duplicated inline prompt ownership, semantic assistant visibility states, and no reintroduction of known fixed geometry hacks.

- [ ] Add a test proving every `var(--scene-space)` consumer has one declared semantic owner or replace the consumers with an existing declared spacing token.
- [ ] Add a test proving Site and Studio no longer each define the same `quickPrompts` array inline.
- [ ] Add contract assertions for launcher semantic states (`data-assistant-state` or equivalent explicit state surface) and reduced-motion behavior.
- [ ] Run focused tests and record expected RED failures before implementation.

### Task 2: Create shared assistant product/config contract

**Files:**

- Create: `packages/contracts/src/assistant.ts`
- Modify: `packages/contracts/src/index.ts`
- Modify: `packages/contracts/package.json` only if a dedicated `./assistant` export is needed
- Test: appropriate contract test under `packages/contracts/tests/`

**Interfaces:**

- Produces shared typed values for identity/copy/quick prompts and interaction policy. The policy must expose semantic intent (for example scroll-idle delay class/config, suppression scene selectors/IDs, motion asset IDs) from one owner rather than duplicated literals in two apps.
- Must not contain prices, current package count, provider choice, unverifiable claims, or platform roadmap promises.

- [ ] Write the contract test first: Site/Studio import shared assistant config; duplicated prompt literals are absent from app components.
- [ ] Implement the smallest shared contract matching existing truthful prompts and privacy/handoff semantics.
- [ ] Export it through the existing contract package pattern.
- [ ] Run contract + Site/Studio assistant tests GREEN.

### Task 3: Implement semantic hide/reveal controller without transport changes

**Files:**

- Modify: `apps/site/components/SupportDock.tsx`
- Modify: `apps/studio/src/site/support/SupportChat.tsx`
- Optional focused helper if duplication would otherwise remain: create one helper per runtime only for DOM event wiring; shared business/presentation truth remains in contract.
- Test: `apps/site/tests/assistantContract.test.ts`, `apps/studio/tests/supportAssistant.test.ts`

**Interfaces:**

- States must distinguish at least idle, scrolling, suppressed-region, and open; open wins over passive suppression.
- Suppression regions are identified by semantic DOM attributes already used on cinematic sections (`data-scene`) or one shared selector contract, never by viewport pixel positions.
- Scroll activity uses one named/configured idle delay from the shared assistant contract or semantic interaction token, not scattered timeout values.

- [ ] Write tests for scroll-start hide, scroll-idle restore, suppression-region hide, open-state precedence, cleanup, Escape/focus restoration.
- [ ] Implement passive scroll listener + cleanup and IntersectionObserver/semantic region detection with no layout measurement guessing.
- [ ] Preserve all existing support API calls, in-memory support token behavior, messages, retry and handoff.
- [ ] Run focused tests GREEN.

### Task 4: Spatial visual system and intrinsic geometry

**Files:**

- Modify: `apps/site/app/globals/_assistant.scss`
- Modify: `apps/studio/src/site/styles/site-base/_assistant.scss`
- Modify: `apps/studio/src/styles/_ui-polish.scss`
- Modify: shared tokens only if a reusable semantic assistant token is genuinely absent; do not create one-off viewport constants.
- Modify media registry only if introducing an already-present original LIVENTO spatial asset.

**Interfaces:**

- CSS consumes semantic assistant state attributes/classes and existing LIVENTO tokens.
- Site launcher remains one accessible button; Studio launcher remains intrinsic and discoverable.
- Spatial appearance uses layered pseudo-elements/registered LIVENTO art, lighting, depth, restrained parallax/float; no copied Skyedge PNG and no required Three.js/WebGL dependency.

- [ ] Remove magic layout literals from Site assistant where equivalent semantic spacing/radius/type tokens or intrinsic `clamp/min/max` geometry can express the intent.
- [ ] Restore real depth separation in panel/header/error state using existing LIVENTO semantic night/deep/mist/action tokens, not arbitrary one-off hex values.
- [ ] Keep minimum interactive targets >=44px where accessibility requires it; this is a usability constraint, not forbidden business hardcoding.
- [ ] Preserve Studio >=1024 measured side-column reflow; closed state remains launcher-footprint only.
- [ ] Add CSS for semantic hide/recede/open states and `prefers-reduced-motion` no-motion fallback.
- [ ] Run Site/Studio assistant tests and `git diff --check`.

### Task 5: Repair confirmed cinematic spacing/CSS ownership regressions

**Files:**

- Modify: `packages/contracts/styles/_cinematic-home.scss`
- Test: `apps/site/tests/homepageCinematic.test.ts` and relevant contract tests

**Interfaces:**

- Produces one valid semantic scene spacing rule; no undefined custom property.

- [ ] Replace/define `--scene-space` using the existing scene spacing system, choosing the solution consistent with neighboring sections and responsive behavior.
- [ ] Consolidate duplicated/conflicting hero secondary-button state rules into one owner without redesigning accepted composition.
- [ ] Do not change brightness/veil values without browser evidence.
- [ ] Run focused cinematic tests GREEN.

### Task 6: Browser acceptance for assistant states

**Files:**

- Modify existing visual harness only where needed; prefer `apps/site/tools/visual-check-shadow.mjs`, `apps/studio/tools/visual-check-studio-shell.cjs` or a narrow assistant harness over a broad new framework.
- Evidence output: existing ignored/output audit directory, not production assets.

**Interfaces:**

- Viewports: 360, 390, 768, 1024, 1366, 1440.
- States: idle, active-scroll, post-scroll-idle, suppressed cinematic region, open, closed-after-Escape, reduced-motion; Studio desktop open/closed reflow.

- [ ] Prove no horizontal overflow and no overlap of primary controls/consent.
- [ ] Prove launcher returns after scroll idle and remains keyboard reachable.
- [ ] Prove Studio open state creates a side column at desktop and overlay remains bounded on smaller viewports.
- [ ] Capture screenshots/evidence and record any browser-tool limitation separately from source defects.

### Task 7: Full verification and handoff

**Files:** no new product behavior.

- [ ] Run Site tests.
- [ ] Run Studio `test:release-ui` and relevant unit tests.
- [ ] Run relevant contract tests, root typecheck, lint, integration/brand as owned by changed files.
- [ ] Run `git diff --check`.
- [ ] Run root/site build outside sandbox if Codex hits EPERM.
- [ ] Ensure `apps/site/next-env.d.ts` has zero final diff after all Next commands.
- [ ] Report exact source files changed, tests/exit codes, browser evidence and remaining risks. Do not claim payment/cinematic/full-site completion from this lane.
