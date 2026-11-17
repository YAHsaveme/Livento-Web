// UI-only switches for customer screens. Code and API contracts stay; only the entry points hide.

// Session media composer in "Bước 2 Nội dung": media library/import, preview frame, timeline,
// background/video/music inspector. HIDDEN: the egress layout page only draws background and overlay
// images for Facebook sessions (see SHOW_SESSION_BACKGROUND_FOREGROUND); video and music assets are
// not exposed.
// Attachments already saved on old sessions are untouched (API data and contract unchanged).
export const SHOW_SESSION_MEDIA_COMPOSER = false;

// "Hình nền và lớp phủ" in "Bước 2 Nội dung": two optional image slots (background behind the host,
// transparent PNG in front of it) on top of the same attach/detach API. Not the full composer: no
// video, music or timeline. The egress layout page draws `background` and `overlay` assets, and
// Facebook sessions with one of them use that layout page. Redundant if SHOW_SESSION_MEDIA_COMPOSER is turned on.
export const SHOW_SESSION_BACKGROUND_FOREGROUND = true;

// "Bố cục khung hình" in "Bước 2 Nội dung": the live frame drawn by the same code as the egress
// page, where the host, the order-code card and pictures (stickers, extra images) are dragged into
// place, plus the background music slot. Replaces the hidden media composer's preview, which stays off.
export const SHOW_SESSION_OBJECT_EDITOR = true;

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
