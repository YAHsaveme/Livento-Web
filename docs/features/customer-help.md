# Customer help center

`/tro-giup` is public in Vite and the Next shadow. The footer, Studio advanced navigation and support dock link to it. Both renderers use the same twelve articles and accent-insensitive search from `packages/contracts/src/help.ts`; styling is shared through the contract package. Search terms stay in component memory and are not added to URLs or analytics events.

Articles cover required verification, password reset, workspace access, Facebook connection, preparation/live recovery, credit/payment/receipts and scoped export/deletion requests. Copy describes current shipped behavior. It does not promise provider availability, cash refunds, support hours/SLA, a VAT invoice or self-service deletion. Future behavior changes should update the shared article rather than fork copy between apps.

Native details/summary supports keyboard disclosure; stable article IDs support direct links. Local search/filter/reset, empty results, anchor opening, keyboard use and no horizontal overflow are covered by `apps/studio/tools/test-help-center.cjs` at390/1280px. The existing guided-Facebook visual command includes this proof. Screenshots stay under the ignored `apps/studio/test-results/help/` directory. API routes are fixture-only in that test; no real support request, account, mail or payment is created.

The backend-free help search is separate from support contact/chat, which keep their existing consent and submission behavior. Search does not bypass verification of merchant APIs.
