const { spawnSync } = require("node:child_process");
const path = require("node:path");
const cwd = path.resolve(__dirname, "..");
for (const [file, reducedMotion] of [
  ["contrast-composition.test.cjs", false],
  ["mobile-visibility-audit.cjs", false],
  ["mobile-visibility-audit.cjs", true],
  ["test-review-studio.cjs", false],
  ["mobile-livestream-audit.cjs", false],
  ["test-live-follow.cjs", false],
  ["test-session-recovery.cjs", false],
]) {
  const result = spawnSync(process.execPath, [path.join(__dirname, file)], {
    cwd,
    windowsHide: true,
    stdio: "inherit",
    timeout: 600000,
    env: {
      ...process.env,
      LIVENTO_REDUCED_MOTION: reducedMotion ? "1" : "",
      LIVENTO_BROWSER_PATH:
        process.env.LIVENTO_BROWSER_PATH ||
        "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
