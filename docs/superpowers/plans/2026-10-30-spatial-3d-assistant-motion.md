# Spatial 3D Assistant Motion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development or superpowers:executing-plans.

**Goal:** Make the LIVENTO assistant 3D-motion-ready without regressing its proven chat, accessibility, suppression, reflow or performance behavior.

**Architecture:** Use a pre-rendered 1:1 3D motion loop as progressive launcher media, with the current LIVENTO WebP orb as poster/fallback. Do not add Three.js/WebGL. Keep the existing assistant state machine and API unchanged. Move motion timing/scale/depth values into the shared assistant token/contract layer.

**Tech Stack:** Next.js/React, Vite/React, `@livento/web-contract`, SCSS semantic tokens, HTML video/image, Playwright.

**Spec:** User-approved Skyedge-inspired spatial assistant direction and current LIVENTO assistant evidence.

## Global Constraints

- Frontend only; Backend/payment/pricing/auth/Admin are out of scope.
- No emoji, no new launcher control, no new runtime 3D dependency.
- No per-app raw motion/timing/scale literals when shared semantic tokens can own them.
- Preserve `idle`, `scrolling`, `suppressed-region`, `open`, focus-visible, Escape focus restore, outside-close, human handoff and desktop reflow.
- Reduced-motion/save-data/missing/decode-failed media must fall back to the current WebP.
- Video when available: muted, loop, playsInline, decorative, non-LCP.
- Do not call the visual “true 3D” until a reviewed moving master actually exists.
- No commit/push/PR/merge/deploy.

## Current Asset Blocker

Topview Seedance 2.5, 720p, 4s, 1:1 requires 6 credits; only 5 are available, so submission cannot run. Blender/ffmpeg were not found locally. The code may become 3D-ready now, but the visual remains the current WebP fallback until a reviewed motion master exists.

## Review Focus

- Reduced-motion/save-data fallback.
- Missing/404/decode-failed motion asset.
- Keyboard focus while passively suppressed.
- Mobile safe-area/panel overlap and horizontal overflow.
- No LCP/high-priority media regression.

### Task 1: Shared motion contract

**Files:** `packages/contracts/src/assistant.ts`, `packages/contracts/styles/_assistant-presentation.scss`, assistant contract tests.

- [ ] Add RED tests for duplicated/raw assistant motion literals and shared media ownership.
- [ ] Centralize timing/easing/scale/depth/media semantics in the existing shared contract/token system.
- [ ] GREEN focused contract tests.

### Task 2: Progressive launcher media

**Files:** `apps/site/components/SupportDock.tsx`, `apps/studio/src/site/support/SupportChat.tsx`, Site/Studio assistant tests.

- [ ] Add RED tests proving both apps consume the same media contract and retain exactly one accessible launcher.
- [ ] Add progressive motion media inside the existing launcher only; current WebP remains poster/fallback.
- [ ] Disable motion for reduced-motion/save-data and recover on media error.
- [ ] Do not change chat transport or assistant visibility/focus logic.
- [ ] GREEN Site/Studio focused tests.

### Task 3: Browser acceptance

**Files if needed:** `tools/assistant-acceptance.mjs`, `apps/site/tools/visual-check-shadow.mjs`, `apps/studio/tools/visual-check-studio-shell.cjs`.

- [ ] Keep existing scroll suppression, focus opacity, panel bounds, consent overlap, Escape and overflow assertions.
- [ ] Add single-launcher, media-fallback and reduced-motion assertions.
- [ ] Verify 360/390/768/1024/1366/1440 where supported.
- [ ] Verify the motion media is non-blocking and not LCP.

### Task 4: True 3D asset integration — blocked until master exists

- [ ] Do not fake a 3D claim from the static WebP.
- [ ] When a reviewed 1:1 loop exists, ingest it through the existing LIVENTO brand/current-wave asset pipeline for both Site and Studio.
- [ ] Verify delivered hash/parity, seamless loop, crisp edges and navy blend.
- [ ] Human visual review on mobile and desktop before calling it true 3D.

### Task 5: Final verification

- [ ] Site tests.
- [ ] Studio release UI tests.
- [ ] Contracts/brand/integration tests owning assistant media.
- [ ] Both typechecks.
- [ ] External root production build.
- [ ] Site and Studio system-Chrome assistant browser acceptance.
- [ ] `git diff --check`.
- [ ] After the final Next build, restore `apps/site/next-env.d.ts` exactly to HEAD if regenerated.
- [ ] Claude independent read-only review.

## Definition of Done

The assistant is 3D-ready when the progressive media architecture and fallback gates pass. It is only described as true 3D after a reviewed moving 3D master is delivered.
