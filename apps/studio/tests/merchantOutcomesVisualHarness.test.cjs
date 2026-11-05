const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(
  path.join(__dirname, "../tools/visual-check-merchant-outcomes.cjs"),
  "utf8",
);
const html = new Function(
  "return " + source.split("const html = ")[1].split(";\n\nconst ok =")[0],
)();
const script = html
  .match(/<script type="module">([\s\S]*?)<\/script>/)[1]
  .replaceAll("import(", "load(");
const boot = new (Object.getPrototypeOf(async function () {}).constructor)(
  "window",
  "document",
  "location",
  "load",
  "btoa",
  script,
);
async function fixture(failure) {
  let commit;
  const listeners = {};
  const window = {
    name: JSON.stringify({ component: "lc-disabled" }),
    sessionStorage: {},
    addEventListener: (name, fn) => {
      listeners[name] = fn;
    },
    fetch: async () => {},
  };
  const React = {
    createElement: (type, props) => ({ type, props }),
    useLayoutEffect: (fn) => fn(),
  };
  const modules = {
    react: { default: React },
    "react-dom/client": {
      createRoot: (_, options) => ({
        render: (el) => {
          commit = (error) => {
            if (error) return options.onUncaughtError(error);
            try {
              el.type();
            } catch (error) {
              options.onUncaughtError(error);
            }
          };
        },
      }),
    },
    "/src/api.ts": { api: { setTokens() {} } },
    "/src/mockData.ts": { streams: [{}], metrics: [], aiHosts: [{}], aiConfigs: [{}] },
    "/src/features/studio-actions/runAction.ts": { createRunAction() {} },
    "/src/features/studio-actions/runtime.ts": { createRuntimeActions: () => ({}) },
  };
  await boot(
    window,
    { getElementById: () => ({}) },
    { href: "http://fixture/?case=test" },
    async (id) => {
      if (failure && id.includes("RescueControls")) throw new Error(failure);
      return modules[id] || {};
    },
    (value) => Buffer.from(value).toString("base64"),
  );
  return { window, commit, listeners };
}
test("fixture becomes ready only after React commits", async () => {
  const { window, commit } = await fixture();
  assert.equal(window.__fixtureState.status, "loading");
  commit();
  assert.equal(window.__fixtureState.status, "ready");
});
test("module rejection reports its cause instead of waiting for an empty fixture", async () => {
  const { window, commit } = await fixture("Vite transform failed: RescueControls.tsx");
  assert.equal(commit, undefined);
  assert.equal(window.__fixtureState.status, "error");
  assert.match(window.__fixtureState.error, /Vite transform failed: RescueControls.tsx/);
});
test("unhandled failures cannot be overwritten by a late commit", async () => {
  const { window, commit, listeners } = await fixture();
  listeners.unhandledrejection({ reason: new Error("bootstrap rejected") });
  commit();
  assert.equal(window.__fixtureState.status, "error");
  assert.match(window.__fixtureState.error, /bootstrap rejected/);
});

test("React uncaught render failure reports an error instead of readiness", async () => {
  const { window, commit } = await fixture();
  commit(new Error("component render failed"));
  assert.equal(window.__fixtureState.status, "error");
  assert.match(window.__fixtureState.error, /component render failed/);
});
const { withFixtureServer, bounded } = require("../tools/merchant-outcomes-server.cjs");
const os = require("node:os");
async function serverFixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "outcomes-server-"));
  fs.mkdirSync(path.join(root, "tools"));
  try {
    await run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
const markedHTML = '<meta name="livento-fixture" content="merchant-outcomes-021">';
test("external override validates fixture and never loads Vite; cleans on runner failure", () =>
  serverFixture(async (root) => {
    let requested;
    await assert.rejects(
      withFixtureServer(
        markedHTML,
        async (base) => {
          assert.equal(base, "http://external");
          throw new Error("scenario failed");
        },
        {
          root,
          base: "http://external/",
          loadVite: () => {
            throw new Error("must not load");
          },
          request: async (url) => {
            requested = url;
            return { ok: true, text: async () => markedHTML };
          },
        },
      ),
      /scenario failed/,
    );
    assert.equal(requested, "http://external/tools/.021-preview.html");
    assert.equal(fs.existsSync(path.join(root, "tools/.021-preview.html")), false);
  }));
test("fallback HTML fails before browser scenarios and removes fixture", () =>
  serverFixture(async (root) => {
    await assert.rejects(
      withFixtureServer(markedHTML, () => assert.fail("must not run"), {
        root,
        base: "http://external",
        request: async () => ({ ok: true, status: 200, text: async () => "app shell" }),
      }),
      /Missing Merchant Outcomes fixture/,
    );
    assert.equal(fs.existsSync(path.join(root, "tools/.021-preview.html")), false);
  }));
test("owned Vite closes on readiness failure", () =>
  serverFixture(async (root) => {
    let closed = 0;
    await assert.rejects(
      withFixtureServer(markedHTML, () => assert.fail("must not run"), {
        root,
        base: "",
        loadVite: async () => ({
          createServer: async () => ({
            listen: async () => {},
            httpServer: { address: () => ({ port: 12345 }) },
            close: async () => {
              closed++;
            },
          }),
        }),
        request: async () => {
          throw new Error("connection refused");
        },
      }),
      /connection refused/,
    );
    assert.equal(closed, 1);
    assert.equal(fs.existsSync(path.join(root, "tools/.021-preview.html")), false);
  }));
test("Vite import failure cleans fixture and bounded operations reject", () =>
  serverFixture(async (root) => {
    await assert.rejects(
      withFixtureServer(markedHTML, () => {}, {
        root,
        base: "",
        loadVite: async () => {
          throw new Error("Vite import failed");
        },
      }),
      /Vite import failed/,
    );
    assert.equal(fs.existsSync(path.join(root, "tools/.021-preview.html")), false);
    await assert.rejects(bounded(new Promise(() => {}), "bootstrap", 10), /bootstrap timed out/);
  }));
test("self-host uses isolated config, dynamic port, and closes after browser failure", () =>
  serverFixture(async (root) => {
    let closed = 0;
    await assert.rejects(
      withFixtureServer(
        markedHTML,
        async (base) => {
          assert.equal(base, "http://127.0.0.1:45678");
          throw new Error("browser launch failed");
        },
        {
          root,
          base: "",
          loadVite: async () => ({
            createServer: async (options) => {
              assert.equal(options.root, root);
              const config = { server: { host: "0.0.0.0", port: 5173, proxy: { "/api": {} } } };
              options.plugins[0].configResolved(config);
              assert.deepEqual(config.server, {
                host: "127.0.0.1",
                port: 0,
                strictPort: false,
                hmr: false,
                open: false,
                proxy: {},
              });
              return {
                listen: async () => {},
                httpServer: { address: () => ({ port: 45678 }) },
                close: async () => {
                  closed++;
                },
              };
            },
          }),
          request: async () => ({ ok: true, text: async () => markedHTML }),
        },
      ),
      /browser launch failed/,
    );
    assert.equal(closed, 1);
    assert.equal(fs.existsSync(path.join(root, "tools/.021-preview.html")), false);
  }));
