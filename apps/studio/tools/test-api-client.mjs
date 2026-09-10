import { build } from "vite";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";

const output = await mkdtemp(join(tmpdir(), "livento-api-test-"));
try {
  await build({
    configFile: false,
    logLevel: "error",
    define: { "import.meta.env": JSON.stringify({ DEV: false, PROD: true }) },
    build: {
      outDir: output,
      emptyOutDir: false,
      minify: false,
      lib: {
        entry: resolve("tests/apiClient.test.ts"),
        formats: ["es"],
        fileName: () => "api-client.test.mjs",
      },
      rolldownOptions: { external: [/^node:/] },
    },
  });
  process.exitCode = await new Promise((done, reject) => {
    const child = spawn(process.execPath, ["--test", join(output, "api-client.test.mjs")], {
      stdio: "inherit",
      windowsHide: true,
    });
    child.on("error", reject);
    child.on("close", (code) => done(code ?? 1));
  });
} finally {
  await rm(output, { recursive: true, force: true });
}
