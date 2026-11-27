// The Homepage film is the user-supplied "DEMO SAAS.mp4" and nothing else. One MP4 serves the muted
// hero loop and the full-length story player; files are built by tools/film/build-demo-saas.mjs.
export const DEMO_SAAS_DIR = "/assets/livento/film";
export const DEMO_SAAS_VIDEO = `${DEMO_SAAS_DIR}/livento-demo-saas-homepage.mp4`;
export const DEMO_SAAS_POSTER = `${DEMO_SAAS_DIR}/livento-demo-saas-poster.webp`;
export const DEMO_SAAS_WIDTH = 1920;
export const DEMO_SAAS_HEIGHT = 1080;
// Window event that lets the story player silence the hero loop while it is playing.
export const DEMO_SAAS_STORY_EVENT = "livento:demo-saas-story";
