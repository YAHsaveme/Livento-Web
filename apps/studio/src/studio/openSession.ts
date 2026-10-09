// The session the person has open in Studio survives leaving the screen (Products tab, F5, Back), so they
// return to what they were preparing instead of the project list.
const key = "livento.studio.open-session";

export function readOpenSession(): string {
  try {
    return window.sessionStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

export function rememberOpenSession(id: string) {
  try {
    window.sessionStorage.setItem(key, id);
  } catch {
    // storage blocked: the person just lands on the project list after a reload
  }
}

export function forgetOpenSession() {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // nothing to forget
  }
}
