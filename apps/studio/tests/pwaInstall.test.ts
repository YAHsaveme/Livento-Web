import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  derivePWAInstallMode,
  isIOSUserAgent,
  isStandaloneDisplay,
} from "../src/site/pwa/installState.ts";

describe("PWA install state", () => {
  it("prioritizes an already installed application", () => {
    assert.equal(
      derivePWAInstallMode({ installed: true, promptAvailable: true, iosDevice: true }),
      "installed",
    );
  });

  it("uses the native browser prompt when available", () => {
    assert.equal(
      derivePWAInstallMode({ installed: false, promptAvailable: true, iosDevice: false }),
      "prompt",
    );
  });

  it("shows manual iOS instructions without a beforeinstallprompt event", () => {
    assert.equal(
      derivePWAInstallMode({ installed: false, promptAvailable: false, iosDevice: true }),
      "ios_manual",
    );
  });

  it("recognizes iPad desktop user agents only when touch is present", () => {
    assert.equal(isIOSUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", 5), true);
    assert.equal(isIOSUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", 0), false);
  });

  it("accepts either standards or iOS standalone state", () => {
    assert.equal(isStandaloneDisplay(true, false), true);
    assert.equal(isStandaloneDisplay(false, true), true);
    assert.equal(isStandaloneDisplay(false, false), false);
  });
});
