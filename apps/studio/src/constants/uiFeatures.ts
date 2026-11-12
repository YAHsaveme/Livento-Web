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

// "Giọng người dẫn" (voice profile picker/creator) in "Bước 2 Nội dung". HIDDEN at the owner's request
// (2026-11-12): the host's voice is chosen with the host itself. The selected profile id and API stay.
export const SHOW_STEP2_VOICE_PANEL = false;

// "Khung phát" (portrait/landscape/square picker) in "Bước 2 Nội dung". HIDDEN at the owner's request
// (2026-11-12). The draft keeps its canvasFormat value; nothing is sent differently.
export const SHOW_STEP2_STREAM_FRAME = false;

// Voice commands ("Giọng nói" button, browser speech recognition). OFF at the owner's request
// (2026-11-12): the button stays but only says the feature is being updated; the microphone is never
// opened. The recognition code and command parser are untouched. Turn on once it is proven with real use.
export const STUDIO_VOICE_COMMANDS_READY = false;
