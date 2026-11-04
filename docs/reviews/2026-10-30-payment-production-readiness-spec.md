# LIVENTO Payment Production Readiness — Contract-Driven Spec

Date: 2026-10-30
Status: NOT_READY — architecture/evidence gate, not an implementation claim
Scope: Livento-Web + read-only Livento-API evidence. Backend remains unchanged.

## Non-negotiables

- No hardcoded plan price, minutes, discount, order, featured position, CTA, payment provider, provider display name, or checkout capability in browser code.
- Frontend renders commercial facts only from server-owned catalog/capability/order contracts.
- Checkout and payment-result must move/cut over as one commerce unit; never split return URLs across runtimes.
- Provider secrets remain backend-only.
- Return/cancel query parameters are hints only; payment truth comes from authenticated API order state/reconciliation.
- Payment/result surfaces are noindex/nofollow and non-cacheable where appropriate.

## Verified current state

- Pricing catalog is substantially API-driven through customer plans/topups; order creation re-reads server plan and snapshots amount/credit.
- PayOS integration exists server-side with signing, webhook verification, provider lookup/reconciliation, idempotency and credit-grant paths.
- Frontend still pins `CHECKOUT_PROVIDER = "payos"` and renders `qua PayOS` in CheckoutPage.
- Backend currently exposes no customer-facing payment capability/default-provider contract.
- `PAYOS_ENABLED=false` is the example/default deployment setting; real credentials are absent from source by design.
- Next does not yet own `/thanh-toan` or `/thanh-toan/ket-qua`; Vite owns the current commerce UI.
- Backend return URL depends on `PUBLIC_WEB_URL`, so cutover must point to the runtime that owns payment-result.

## Required additive backend capability contract

Introduce a customer-safe endpoint such as `GET /api/v1/customer/payments/capabilities` (exact route may follow existing API conventions). It must return only public capability metadata, never credentials.

Minimum semantics:

- `checkout_enabled`: server-owned global availability.
- `default_provider`: nullable provider ID chosen by server policy, never guessed by browser.
- `providers[]`: provider ID, public display label, enabled/checkout-available state, and optional maintenance/unavailable reason suitable for customer UI.
- Optional provider redirect-host policy only if the backend can safely expose exact public host/suffix metadata; otherwise expose a provider-bound server redirect/continuation mechanism instead of duplicating host truth in frontend.
- Version/observed-at metadata if capability can change during a release.

Backend must reject checkout requests for providers not currently enabled, even if a stale client requests one.

## Frontend contract after capability exists

- Remove compile-time provider selection and provider-specific CTA literals.
- Load capability before enabling checkout; fail closed when unavailable.
- Render provider label/availability from capability response.
- Continue validating checkout URL against server-authorized provider semantics; do not trust arbitrary redirects.
- Pricing card remains catalog-driven. Checkout order confirmation displays order/server snapshot when it differs from current catalog.
- Never infer successful payment from redirect query.

## Runtime cutover gate

Choose one explicit topology and test it end-to-end:

1. Keep checkout + result on Vite temporarily, with Next `migrationHref` pointing to a verified production Vite origin and Backend `PUBLIC_WEB_URL` returning to that same commerce runtime; or
2. Migrate checkout + result together into Next, then mark both route statuses ready in one wave and update `PUBLIC_WEB_URL` only after deployment verification.

Do not move only checkout or only payment-result.

## Production/staging evidence required before saying payment is complete

- Real environment capability endpoint reports the intended enabled provider.
- Create order from a real API catalog item.
- Redirect to provider over trusted HTTPS.
- Complete a staging/provider test payment.
- Provider callback/webhook signature is verified.
- Reconciliation confirms paid state independent of browser query.
- Order becomes PAID exactly once.
- Live Credit grant is applied exactly once and visible to the correct workspace.
- Retry/reload/cancel/late webhook/lost webhook/idempotent duplicate paths are exercised.
- Payment result deep link works signed-in and after session refresh/re-login.
- Noindex/no-store behavior verified for checkout/result.
- Mobile/desktop browser acceptance and accessibility pass.

## Current blockers

P0: no dynamic payment-provider capability contract.
P0: commerce route ownership/return-URL topology not yet cut over as one unit.
P0: no real staging credential/webhook/settlement/credit-grant E2E evidence in this worktree.
P1: provider label/CTA and trusted-host policy are still compile-time frontend facts.
CLOSED: legacy Vite Hero/SEO/pricing fixed commercial price and trial-quantity claims were removed; pricing now follows the API catalog with runtime browser evidence. Remaining checkout presentation cleanup is tracked separately and does not resolve the provider-capability blocker.

## Stop rule

Do not fake readiness by omitting the provider field and relying on a backend default. That only moves hidden hardcoding to another layer. Until the capability contract + runtime topology + real staging E2E are verified, status remains NOT_READY.
