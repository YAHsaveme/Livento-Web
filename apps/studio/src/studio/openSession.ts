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

// Which session room is on screen right now (not just remembered for F5). The re-entry banner reads
// this so it hides inside the live room itself but still shows while a new session is being created.
let roomOnScreen = "";
export const studioRoomEvent = "livento:studio-room-changed";
export function setStudioRoom(id: string) {
  if (roomOnScreen === id) return;
  roomOnScreen = id;
  window.dispatchEvent(new Event(studioRoomEvent));
}
export const getStudioRoom = () => roomOnScreen;

export function forgetOpenSession() {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // nothing to forget
  }
}
