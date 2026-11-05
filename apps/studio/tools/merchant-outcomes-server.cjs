const fs = require("node:fs");
const path = require("node:path");

const marker = '<meta name="livento-fixture" content="merchant-outcomes-021">';
async function bounded(operation, label, timeout = 10000) {
  let timer;
  try {
    return await Promise.race([
      operation,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out after ${timeout}ms`)),
          timeout,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function withFixtureServer(html, run, options = {}) {
  const root = options.root || path.resolve(__dirname, "..");
  const preview = path.join(root, "tools/.021-preview.html");
  const external = options.base ?? process.env.LIVENTO_VISUAL_BASE_URL;
  const loadVite = options.loadVite || (() => import("vite"));
  const request = options.request || fetch;
  let server;
  let owned = false;
  let expired = false;
  try {
    // Exclusive creation prevents concurrent runs from replacing each other's fixture.
    fs.writeFileSync(preview, html, { flag: "wx" });
    owned = true;
    let base = external;
    if (!external) {
      const startup = (async () => {
        const { createServer } = await loadVite();
        const instance = await createServer({
          root,
          plugins: [
            {
              name: "merchant-outcomes-isolation",
              configResolved(config) {
                Object.assign(config.server, {
                  host: "127.0.0.1",
                  port: 0,
                  strictPort: false,
                  hmr: false,
                  open: false,
                  proxy: {},
                });
              },
            },
          ],
        });
        server = instance;
        if (expired) {
          await instance.close();
          return;
        }
        await instance.listen();
        if (expired) {
          await instance.close();
          return;
        }
        const address = instance.httpServer.address();
        return `http://127.0.0.1:${address.port}`;
      })();
      try {
        base = await bounded(startup, "Vite bootstrap");
      } catch (error) {
        expired = true;
        throw error;
      }
    }
    const url = base.replace(/\/$/, "") + "/tools/.021-preview.html";
    await bounded(
      (async () => {
        const response = await request(url, { signal: AbortSignal.timeout(8000) });
        if (!response.ok || !(await response.text()).includes(marker)) {
          throw new Error(
            `Missing Merchant Outcomes fixture at /tools/.021-preview.html (HTTP ${response.status}); external Vite must serve this apps/studio worktree, not its application fallback`,
          );
        }
      })(),
      "Fixture HTTP readiness",
    );
    return await run(base.replace(/\/$/, ""));
  } finally {
    try {
      if (server) await bounded(server.close(), "Vite shutdown");
    } finally {
      if (owned) fs.rmSync(preview, { force: true });
    }
  }
}
module.exports = { withFixtureServer, bounded };
