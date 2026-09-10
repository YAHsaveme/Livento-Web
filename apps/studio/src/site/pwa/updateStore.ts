import { useSyncExternalStore } from "react";
import { registerSW } from "virtual:pwa-register";

export type PWAUpdateSnapshot = {
  offlineReady: boolean;
  updateAvailable: boolean;
  updating: boolean;
};

let current: PWAUpdateSnapshot = {
  offlineReady: false,
  updateAvailable: false,
  updating: false,
};
let updateServiceWorker: ((reloadPage?: boolean) => Promise<void>) | null = null;
const listeners = new Set<() => void>();

function setState(next: Partial<PWAUpdateSnapshot>) {
  current = { ...current, ...next };
  listeners.forEach((listener) => listener());
}

if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  updateServiceWorker = registerSW({
    immediate: true,
    onOfflineReady: () => setState({ offlineReady: true }),
    onNeedRefresh: () => setState({ updateAvailable: true }),
    onRegisterError: () => {
      // Installability is an enhancement. The online web app remains available.
    },
  });
}

export function usePWAUpdate() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => current,
  );
}

export async function applyPWAUpdate() {
  if (!updateServiceWorker || current.updating) return;
  setState({ updating: true });
  try {
    await updateServiceWorker(true);
  } finally {
    setState({ updating: false });
  }
}

export function dismissPWAOfflineReady() {
  setState({ offlineReady: false });
}
