import { useSyncExternalStore } from "react";
import { normalizeRoutePath, routePaths } from "@livento/web-contract";
import { platformAdminMockFlag } from "../../features/platform-admin/mockMode";
import {
  derivePWAInstallMode,
  isIOSUserAgent,
  isStandaloneDisplay,
  type PWAInstallMode,
} from "./installState";

type InstallChoice = { outcome: "accepted" | "dismissed"; platform: string };

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallChoice>;
}

export type PWAInstallSnapshot = {
  installed: boolean;
  online: boolean;
  mode: PWAInstallMode;
  promptAvailable: boolean;
  lastOutcome: InstallChoice["outcome"] | "";
};

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let lastOutcome: PWAInstallSnapshot["lastOutcome"] = "";
let currentSnapshot: PWAInstallSnapshot | null = null;
let networkOnline = typeof navigator === "undefined" ? true : navigator.onLine;
let networkProbeVersion = 0;
const listeners = new Set<() => void>();

function installed() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const mediaMatches = window.matchMedia?.("(display-mode: standalone)").matches || false;
  const navigatorStandalone = Boolean(
    (navigator as Navigator & { standalone?: boolean }).standalone,
  );
  return isStandaloneDisplay(mediaMatches, navigatorStandalone);
}

function iosDevice() {
  if (typeof navigator === "undefined") return false;
  return isIOSUserAgent(navigator.userAgent, navigator.maxTouchPoints || 0);
}

function emit() {
  currentSnapshot = buildSnapshot();
  listeners.forEach((listener) => listener());
}

function buildSnapshot(): PWAInstallSnapshot {
  const isInstalled = installed();
  const promptAvailable = deferredPrompt !== null;
  return {
    installed: isInstalled,
    online: networkOnline,
    mode: derivePWAInstallMode({ installed: isInstalled, promptAvailable, iosDevice: iosDevice() }),
    promptAvailable,
    lastOutcome,
  };
}

function snapshot() {
  if (!currentSnapshot) currentSnapshot = buildSnapshot();
  return currentSnapshot;
}

const serverSnapshot: PWAInstallSnapshot = {
  installed: false,
  online: true,
  mode: "browser_manual",
  promptAvailable: false,
  lastOutcome: "",
};

if (typeof window !== "undefined") {
  const probeConnectivity = async () => {
    // This store is also imported by the home page before route selection.
    // Keep the dev-only Admin preview offline even during module initialization.
    if (
      platformAdminMockFlag() &&
      normalizeRoutePath(window.location.pathname) === routePaths.platformAdmin
    )
      return;
    const version = ++networkProbeVersion;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4000);
    try {
      // `/healthz` is excluded from the service-worker navigation fallback, so
      // a response proves origin reachability rather than cache availability.
      await fetch(`/healthz?connectivity=${Date.now()}`, {
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal,
      });
      if (version === networkProbeVersion && !networkOnline) {
        networkOnline = true;
        emit();
      }
    } catch {
      if (version === networkProbeVersion && networkOnline) {
        networkOnline = false;
        emit();
      }
    } finally {
      window.clearTimeout(timeout);
    }
  };

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    lastOutcome = "";
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    lastOutcome = "accepted";
    emit();
  });
  window.addEventListener("online", () => void probeConnectivity());
  window.addEventListener("offline", () => {
    networkProbeVersion += 1;
    networkOnline = false;
    emit();
  });
  window.addEventListener("pageshow", () => void probeConnectivity());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void probeConnectivity();
  });
  void probeConnectivity();
}

export function usePWAInstall() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot,
    () => serverSnapshot,
  );
}

export async function requestPWAInstall() {
  const prompt = deferredPrompt;
  if (!prompt) return "unavailable" as const;
  await prompt.prompt();
  const choice = await prompt.userChoice;
  lastOutcome = choice.outcome;
  deferredPrompt = null;
  emit();
  return choice.outcome;
}
