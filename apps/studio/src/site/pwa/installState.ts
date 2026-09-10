export type PWAInstallMode = "installed" | "prompt" | "ios_manual" | "browser_manual";

export function derivePWAInstallMode({
  installed,
  promptAvailable,
  iosDevice,
}: {
  installed: boolean;
  promptAvailable: boolean;
  iosDevice: boolean;
}): PWAInstallMode {
  if (installed) return "installed";
  if (promptAvailable) return "prompt";
  if (iosDevice) return "ios_manual";
  return "browser_manual";
}

export function isStandaloneDisplay(mediaMatches: boolean, navigatorStandalone: boolean) {
  return mediaMatches || navigatorStandalone;
}

export function isIOSUserAgent(userAgent: string, touchPoints: number) {
  return /iPad|iPhone|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && touchPoints > 1);
}
