import { pathToFileURL } from "node:url";

// Release-only preflight. Local dev/build retain their existing origin behavior.
export function validateReleaseOrigins(env = process.env) {
  for (const key of ["LIVENTO_API_ORIGIN", "NEXT_PUBLIC_LIVENTO_VITE_ORIGIN"]) {
    const value = env[key];
    const fail = () => {
      // Do not echo values: malformed URLs may contain credentials.
      throw new Error(
        `${key} must be an explicit HTTPS release origin without credentials, path, query, fragment, loopback or placeholder host.`,
      );
    };
    if (typeof value !== "string" || !value.trim()) fail();
    let url;
    try {
      url = new URL(value);
    } catch {
      fail();
    }
    // Require origin syntax before URL normalization can erase path segments.
    if (!/^https:\/\/[^/?#\\\s]+\/?$/i.test(value)) fail();
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      fail();
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    const ciFixture =
      env.CI === "true" &&
      env.LIVENTO_CI_ORIGIN_FIXTURES === "1" &&
      value ===
        (key === "LIVENTO_API_ORIGIN"
          ? "https://ci-api.example.com"
          : "https://ci-vite.example.com");
    if (
      !ciFixture &&
      (host === "example.com" ||
        host.endsWith(".example.com") ||
        host === "example.org" ||
        host.endsWith(".example.org") ||
        host === "example.net" ||
        host.endsWith(".example.net"))
    )
      fail();
    // WHATWG URL canonicalizes alternate IPv4 forms and IPv6 compression.
    if (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host === "invalid" ||
      host.endsWith(".invalid") ||
      host === "test" ||
      host.endsWith(".test") ||
      /^127\./.test(host) ||
      host === "[::1]" ||
      /^\[::ffff:7f[0-9a-f]{2}:[0-9a-f]+\]$/.test(host)
    )
      fail();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    validateReleaseOrigins();
    console.log("Release origins validated.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
