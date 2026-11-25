/** Pure playback rules for the Homepage DEMO SAAS hero loop (kept free of React/DOM so they are unit-tested). */

export type HeroAutoplayPreferences = {
  reducedMotion: boolean;
  reducedData: boolean;
  /** navigator.connection.saveData; undefined where the API does not exist. */
  saveData: boolean | undefined;
};

/** Autoplay only when the visitor has not asked for less motion or less data. */
export function heroAutoplayAllowed(preferences: HeroAutoplayPreferences): boolean {
  return !preferences.reducedMotion && !preferences.reducedData && !preferences.saveData;
}

export type HeroPlaybackState = {
  armed: boolean;
  allowed: boolean;
  visible: boolean;
  storyPlaying: boolean;
  /** The visitor pressed the pause control; nothing else may restart the loop. */
  userPaused: boolean;
};

export function heroShouldPlay(state: HeroPlaybackState): boolean {
  return state.armed && state.allowed && state.visible && !state.storyPlaying && !state.userPaused;
}
