// UI-only switches for customer screens. Code and API contracts stay; only the entry points hide.

// Session media composer in "Bước 2 Nội dung": media library/import, preview frame, timeline,
// background/video/music inspector. HIDDEN because nothing consumes it in a real live:
// session assets only reach the custom studio-layout egress (livekit_runtime.go: customBaseURL is
// built only when p0 == nil), and Facebook P0 sessions (LIVENTO_P0_BUSINESS_CONVERGENCE_ENABLED=true)
// use LiveKit's default grid. 0 composition assets / 0 studio-layout requests in 30 days
// (023-prep/BUSINESS_MODEL_2026-11/LIVE_OVERLAY_PRODUCT_CODE_DESIGN_2026-11-12.md section 1).
// Attachments already saved on old sessions are untouched (API data and contract unchanged).
// Turn on again once the overlay/layout egress ships.
export const SHOW_SESSION_MEDIA_COMPOSER = false;

// "Kịch bản gợi ý" textarea (metadata.studio_script). HIDDEN: no Go API/Runtime code reads
// studio_script, so the claim "AI tuân theo" was not true. The real script is the merchant script
// review section. The value is still loaded/saved (draft logic unchanged) so old text is kept.
export const SHOW_SCRIPT_HINT = false;
