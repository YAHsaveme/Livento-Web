import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const fixtures = {
  CI: "true",
  LIVENTO_CI_ORIGIN_FIXTURES: "1",
  LIVENTO_API_ORIGIN: "https://ci-api.example.com",
  NEXT_PUBLIC_LIVENTO_VITE_ORIGIN: "https://ci-vite.example.com",
};

test("release origins reject unsafe values for either variable", async () => {
  const { validateReleaseOrigins } = await import("../tools/validate-release-origins.mjs");
  const invalid = [
    undefined,
    "",
    "   ",
    "not-a-url",
    "//example.com",
    "http://example.com",
    "https://localhost",
    "https://sub.localhost",
    "https://LOCALHOST.",
    "https://127.0.0.1",
    "https://127.2.3.4",
    "https://2130706433",
    "https://[::1]",
    "https://[::ffff:127.0.0.1]",
    "https://api.invalid",
    "https://api.invalid.",
    "https://api.test",
    "https://user@example.com",
    "https://user:password@example.com",
    "https://example.com/path",
    "https://example.com/?q=1",
    "https://example.com/#hash",
    "https://example.com/?",
    "https://example.com/#",
  ];
  for (const key of ["LIVENTO_API_ORIGIN", "NEXT_PUBLIC_LIVENTO_VITE_ORIGIN"]) {
    for (const value of invalid) {
      assert.throws(
        () => validateReleaseOrigins({ ...fixtures, [key]: value }),
        new RegExp(key),
        `${key} must reject ${value}`,
      );
    }
  }
  assert.doesNotThrow(() => validateReleaseOrigins(fixtures));
  assert.throws(() => validateReleaseOrigins({ ...fixtures, CI: "false" }));
  assert.throws(() =>
    validateReleaseOrigins({ ...fixtures, LIVENTO_CI_ORIGIN_FIXTURES: undefined }),
  );
  assert.doesNotThrow(() =>
    validateReleaseOrigins({
      LIVENTO_API_ORIGIN: "https://contest.com:8443/",
      NEXT_PUBLIC_LIVENTO_VITE_ORIGIN: "https://latest.com/",
    }),
  );
});

test("Docker requires explicit release origins and the guarded build", () => {
  const docker = read("../../../deployments/site/Dockerfile");
  for (const key of ["LIVENTO_API_ORIGIN", "NEXT_PUBLIC_LIVENTO_VITE_ORIGIN"]) {
    assert.match(docker, new RegExp(`^ARG ${key}\\s*$`, "m"));
  }
  assert.doesNotMatch(docker, /\.invalid|localhost|127\.0\.0\.1|\[::1\]/);
  assert.match(docker, /^RUN npm run build:release\s*$/m);
});

test("CI and package scripts exercise the same release guard", () => {
  const ci = read("../../../.github/workflows/ci.yml")
    .split("  frontend-next-shadow:")[1]
    .split("  secret-scan:")[0];
  assert.doesNotMatch(ci, /\.invalid/);
  assert.match(ci, /run: npm run build:release/);
  for (const key of ["LIVENTO_API_ORIGIN", "NEXT_PUBLIC_LIVENTO_VITE_ORIGIN"]) {
    assert.match(ci, new RegExp(`${key}: https://ci-[a-z]+\\.example\\.com`));
  }
  const { scripts } = JSON.parse(read("../package.json"));
  assert.equal(scripts.build, "next build");
  assert.equal(
    scripts["build:release"],
    "node tools/validate-release-origins.mjs && npm run build",
  );
  assert.match(scripts.test, /tests\/\*\.test\.mjs/);
});
