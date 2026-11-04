import { build } from "vite";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";

const output = await mkdtemp(join(tmpdir(), "livento-api-test-"));
try {
  const suites = [
    "apiClient",
    "customerExport",
    "customerCheckout",
    "legacyCheckoutCompatibility",
    "executionOutcome",
    "studioActions",
    "merchantOutcomes",
    "commandEntryPoints",
    "platformAdmin",
  ];
  for (const requested of process.argv.slice(2)) {
    const match = /^tests\/([A-Za-z0-9]+)\.test\.ts$/.exec(requested);
    if (!match) throw new Error(`Expected a test file inside tests/: ${requested}`);
    if (!suites.includes(match[1])) suites.push(match[1]);
  }
  for (const suite of suites)
    await build({
      configFile: false,
      logLevel: "error",
      define: { "import.meta.env": JSON.stringify({ DEV: false, PROD: true }) },
      build: {
        outDir: output,
        emptyOutDir: false,
        minify: false,
        lib: {
          entry: resolve(`tests/${suite}.test.ts`),
          formats: ["es"],
          fileName: () => `${suite}.test.mjs`,
        },
        rolldownOptions: { external: [/^node:/] },
      },
    });
  process.exitCode = await new Promise((done, reject) => {
    const child = spawn(
      process.execPath,
      ["--test", ...suites.map((suite) => join(output, `${suite}.test.mjs`))],
      {
        stdio: "inherit",
        windowsHide: true,
      },
    );
    child.on("error", reject);
    child.on("close", (code) => done(code ?? 1));
  });
} finally {
  await rm(output, { recursive: true, force: true });
}
