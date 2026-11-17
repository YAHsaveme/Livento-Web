const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const frontendRoot = path.resolve(__dirname, "..");
const repositoryRoot = path.resolve(frontendRoot, "../..");
const distRoot = path.join(frontendRoot, "dist");

function read(relativePath) {
  return fs.readFileSync(path.join(frontendRoot, relativePath), "utf8");
}

function pngDimensions(relativePath) {
  const buffer = fs.readFileSync(path.join(frontendRoot, relativePath));
  const signature = buffer.subarray(0, 8).toString("hex");
  assert.equal(signature, "89504e470d0a1a0a", `${relativePath} must be a PNG`);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function assertNoCacheHeader(configPath) {
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  for (const source of ["/sw.js", "/manifest.webmanifest"]) {
    const rule = config.headers?.find((entry) => entry.source === source);
    const cacheControl =
      rule?.headers?.find((entry) => entry.key.toLowerCase() === "cache-control")?.value || "";
    assert.match(cacheControl, /no-cache/);
    assert.match(cacheControl, /no-store/);
  }
}

assert.ok(fs.existsSync(distRoot), "Run `npm run build` before validating the PWA");

const manifest = JSON.parse(read("dist/manifest.webmanifest"));
assert.equal(manifest.name, "LIVENTO AI Livestream Studio");
assert.equal(manifest.short_name, "LIVENTO");
assert.equal(manifest.display, "standalone");
assert.equal(manifest.start_url, "/studio");
assert.equal(manifest.scope, "/");
assert.equal(manifest.lang, "vi");
assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192"));
assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512"));
assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "maskable"));
assert.deepEqual(pngDimensions("public/pwa/icon-192.png"), { width: 192, height: 192 });
assert.deepEqual(pngDimensions("public/pwa/icon-512.png"), { width: 512, height: 512 });
assert.deepEqual(pngDimensions("public/pwa/icon-maskable-512.png"), { width: 512, height: 512 });
assert.deepEqual(pngDimensions("public/pwa/apple-touch-icon.png"), { width: 180, height: 180 });

const indexHTML = read("dist/index.html");
assert.match(indexHTML, /rel="manifest"[^>]+href="\/manifest\.webmanifest"/);
assert.match(indexHTML, /rel="apple-touch-icon"[^>]+href="\/pwa\/apple-touch-icon\.png"/);

const serviceWorker = read("dist/sw.js");
assert.match(serviceWorker, /createHandlerBoundToURL\("\/index\.html"\)/);
assert.match(serviceWorker, /healthz/);
assert.match(serviceWorker, /api/);

const precacheURLs = [...serviceWorker.matchAll(/url:"([^"]+)"/g)].map((match) => match[1]);
assert.ok(precacheURLs.length > 0, "Service worker must contain a precache manifest");
assert.equal(
  new Set(precacheURLs).size,
  precacheURLs.length,
  "Precache entries must not be duplicated",
);
assert.ok(precacheURLs.includes("index.html"));
assert.ok(precacheURLs.includes("manifest.webmanifest"));
for (const slug of ["nhat-anh", "nu-mac-dinh"]) {
  const url = `avatars/${slug}.jpg`;
  assert.ok(precacheURLs.includes(url), `Avatar must be available offline: ${url}`);
  assert.deepEqual(
    fs.readFileSync(path.join(distRoot, url)),
    fs.readFileSync(path.join(frontendRoot, "public", url)),
  );
}
assert.match(serviceWorker, /avatars/);
assert.ok(precacheURLs.every((url) => !url.startsWith("api/") && url !== "healthz"));
assert.ok(
  precacheURLs.every((url) => !/\.(?:mp4|webm|mov|m4a|mp3|wav)(?:$|\?)/i.test(url)),
  "Large media must not be precached",
);
assert.ok(
  precacheURLs.every((url) => !url.startsWith("library/")),
  "The built-in library must load when picked, not be precached",
);
for (const url of precacheURLs) {
  assert.ok(fs.existsSync(path.join(distRoot, url)), `Missing precached asset: ${url}`);
}

const precacheBytes = precacheURLs.reduce(
  (total, url) => total + fs.statSync(path.join(distRoot, url)).size,
  0,
);
assert.ok(
  precacheBytes < 6 * 1024 * 1024, // sanity guard; 5 MiB was exceeded by 2.6 KB once pricing + media-orders UI joined the 1.5 MB hero image (2026-11-09)
  `Offline shell is unexpectedly large: ${precacheBytes} bytes`,
);

assertNoCacheHeader(path.join(repositoryRoot, "vercel.json"));
assertNoCacheHeader(path.join(frontendRoot, "vercel.json"));
const nginx = fs.readFileSync(path.join(repositoryRoot, "deployments/studio/nginx.conf"), "utf8");
assert.match(nginx, /location = \/sw\.js[\s\S]+?no-cache, no-store, must-revalidate/);
assert.match(
  nginx,
  /location = \/manifest\.webmanifest[\s\S]+?no-cache, no-store, must-revalidate/,
);

process.stdout.write(
  `${JSON.stringify(
    {
      manifest: manifest.name,
      display: manifest.display,
      precacheEntries: precacheURLs.length,
      precacheBytes,
      apiCached: false,
      mediaCached: false,
      cacheHeaders: "revalidate",
    },
    null,
    2,
  )}\n`,
);
