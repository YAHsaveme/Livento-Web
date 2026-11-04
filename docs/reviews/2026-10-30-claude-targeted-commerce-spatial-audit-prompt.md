# Claude targeted follow-up — read-only only

Your previous audit found useful CSS issues but omitted most requested domains. Do NOT edit files. Focus only on the following and return concise, evidence-based output.

A. PAYMENT / COMMERCE
Read Livento-Web checkout/pricing files and Livento-API customer-service payment code/docs. Trace: Homepage pricing -> /thanh-toan -> POST billing/checkout -> PayOS/MoMo provider -> webhook/IPN -> provider lookup/verification -> settlement -> credit grant -> result page. State what is code-complete versus what still needs runtime/production configuration. Find any frontend compile-time provider selection or business facts that violate the user's no-hardcode requirement. Do not expose secret values.

B. FULL UI COVERAGE
Read packages/contracts/src/routes.ts, apps/studio/src/site/SiteRouter.tsx, apps/studio/src/mockData.ts modules, apps/studio/src/features/platform-admin/AdminNavigation.tsx and existing browser/visual tools. Produce a compact matrix: route/module/admin view -> Exists -> Browser evidence available? -> migration/coverage risk. Do not assume a component is visually complete because it exists.

C. SPATIAL 3D ASSISTANT
Read current SupportDock/SupportChat plus Site and Studio assistant SCSS. Design an ORIGINAL LIVENTO spatial assistant contract inspired by the measured Skyedge behavior but not copying assets/copy. Required: data/config ownership, semantic states, hide during active scroll, reveal after idle using a debounced state not a magic layout hack, hide/recede in cinematic/product regions, open transition, desktop Studio reflow, mobile bounded overlay, safe areas, keyboard/focus/reduced motion, asset strategy for true 3D-looking launcher without WebGL requirement, and performance budget. Identify hard-coded inline quick prompts/layout constants that should move to contract/tokens/config.

D. TRUE CINEMATIC MEDIA
Use existing Homepage media result/spec plus current CinematicMedia and contracts. Define acceptance criteria for real motion footage: continuous temporal motion, camera/object motion, not still-image slideshow; real MP4/WebM source/master; shot continuity; poster fallback; Save-Data/reduced-motion; LCP and range/cache; native resolution and bitrate/quality provenance. Explain what current LIVENTO assets can/cannot prove.

Also verify the suspected undefined `--scene-space` issue in _cinematic-home.scss and classify severity.

Output exactly these sections: VERDICT; P0; P1; PAYMENT GATE; COVERAGE MATRIX; SPATIAL ASSISTANT CONTRACT; CINEMATIC CONTRACT; CODEX ORDER. Keep it frontend-only for implementation unless you identify a Backend contract gap, in which case flag it without editing Backend.
