import { routePaths } from "./routes.ts";

export type ServingEntry = {
  id: string;
  source: "routes.ts" | "standalone" | "legacy-static" | "asset" | "generated" | "proposed";
  match: string | RegExp;
  kind:
    | "public"
    | "legal"
    | "alias"
    | "gated"
    | "auth"
    | "transactional"
    | "app"
    | "admin"
    | "static"
    | "redirect";
  exposure: "public-indexable" | "public-noindex" | "private";
  host: "canonical" | "app" | "both";
  hostInterim: "canonical" | "app" | "both";
  renderer: "next" | "vite" | "static";
  status: number;
  location: string | null;
  canonical: string | null;
  robotsMeta: string | null;
  xRobotsTag: string | null;
  cacheControl: string | null;
  referrerPolicy: string | null;
  sitemap: boolean;
  swNavigateFallback: boolean;
  handoffWave: string;
  completionWave: string;
  productionWave: string | null;
  servingAcceptanceWave: string;
  testId: string;
};

const immutable = "public, max-age=31536000, immutable";
const revalidating = "public, max-age=0, must-revalidate";
const base: Omit<ServingEntry, "id" | "match"> = {
  source: "routes.ts",
  kind: "app",
  exposure: "private",
  host: "app",
  hostInterim: "app",
  renderer: "vite",
  status: 200,
  location: null,
  canonical: null,
  robotsMeta: null,
  xRobotsTag: "noindex, nofollow",
  cacheControl: null,
  referrerPolicy: null,
  sitemap: false,
  swNavigateFallback: false,
  handoffWave: "W2b",
  completionWave: "W2b",
  productionWave: null,
  servingAcceptanceWave: "W2b",
  testId: "L-045a",
};
const entry = (
  id: string,
  match: string | RegExp,
  patch: Partial<ServingEntry> = {},
): ServingEntry => ({ ...base, id, match, ...patch });
const publicIds = ["home", "about", "privacy", "terms", "contact", "help"] as const;
const publicEntry = (id: string, match: string, patch: Partial<ServingEntry> = {}) =>
  entry(id, match, {
    kind: id === "privacy" || id === "terms" ? "legal" : "public",
    exposure: "public-indexable",
    host: "canonical",
    hostInterim: "both",
    renderer: "next",
    canonical: match,
    sitemap: true,
    xRobotsTag: null,
    swNavigateFallback: true,
    handoffWave: "W3a",
    servingAcceptanceWave: "W3a",
    completionWave: id === "home" ? "W4" : "W5a",
    testId: id === "home" ? "SP-01" : "SP-03/SP-04",
    ...patch,
  });
const produced = {
  source: "asset",
  kind: "static",
  exposure: "public-noindex",
  host: "both",
  hostInterim: "both",
  renderer: "static",
  xRobotsTag: "noindex",
  productionWave: "W0b",
  completionWave: "W9c",
} as const;

/** Target semantics; hostInterim records the H1-open interval. No hostname is selected here. */
export const servingPolicy: readonly ServingEntry[] = [
  ...publicIds.map((id) => publicEntry(id, routePaths[id])),
  publicEntry("pricing", "/bang-gia", {
    source: "proposed",
    completionWave: "W5b",
    testId: "SP-02",
  }),
  publicEntry("howItWorks", "/cach-hoat-dong", { source: "proposed", testId: "SP-03" }),
  ...(["login", "register", "invitation", "forgotPassword"] as const).map((id) =>
    entry(id, routePaths[id], { kind: "auth", testId: "PF-01" }),
  ),
  ...(["checkout", "paymentResult"] as const).map((id) =>
    entry(id, routePaths[id], { kind: "transactional", cacheControl: "no-store", testId: "PF-02" }),
  ),
  ...(["tikTokOAuthCallback", "platformOAuthCallback"] as const).map((id) =>
    entry(id, routePaths[id], {
      kind: "transactional",
      cacheControl: "no-store",
      referrerPolicy: "no-referrer",
      testId: "PF-03",
    }),
  ),
  entry("studio", /^\/studio(?:\/.*)?$/, { testId: "PF-04", swNavigateFallback: true }),
  entry("runtimeOperations", routePaths.runtimeOperations, {
    testId: "PF-05",
    swNavigateFallback: true,
  }),
  entry("platformAdmin", routePaths.platformAdmin, { kind: "admin", testId: "PF-06/PF-07" }),
  entry("standalone:studioLayout", "/studio-layout.html", {
    source: "standalone",
    kind: "static",
    renderer: "static",
    cacheControl: "no-store",
    referrerPolicy: "no-referrer",
    testId: "PF-08",
  }),
  entry("product", routePaths.product, {
    kind: "gated",
    exposure: "public-indexable",
    xRobotsTag: null,
    testId: "PF-09",
  }),
  entry("kolMarketplace", routePaths.kolMarketplace, {
    kind: "gated",
    exposure: "public-indexable",
    xRobotsTag: null,
    testId: "PF-09",
  }),
  entry("download", routePaths.download, {
    kind: "public",
    exposure: "public-indexable",
    host: "canonical",
    hostInterim: "both",
    renderer: "next",
    xRobotsTag: null,
    handoffWave: "W3a",
    servingAcceptanceWave: "W3a",
    completionWave: "W5a",
    testId: "SP-05",
  }),
  entry("proposed:guide", /^\/huong-dan\/.*$/, {
    source: "proposed",
    kind: "gated",
    exposure: "public-noindex",
    host: "both",
    hostInterim: "both",
    renderer: "next",
    xRobotsTag: "noindex",
    handoffWave: "W3a",
    servingAcceptanceWave: "W3a",
    completionWave: "W3a",
    testId: "SP-06",
  }),
  ...["privacy", "terms", "data-deletion", "deletion"].map((id) =>
    entry(`static:legal:${id}`, `/legal/${id}.html`, {
      source: "legacy-static",
      kind: "static",
      renderer: "static",
      exposure: "public-indexable",
      xRobotsTag: null,
      completionWave: "H2",
      testId: "SP-07",
    }),
  ),
  entry("asset:official", /^\/brand\/official\/.*\.svg$/, {
    ...produced,
    // Official logos keep their file names when replaced, so they must not be cached as immutable.
    cacheControl: "public, max-age=86400, must-revalidate",
    testId: "SP-25b",
  }),
  entry("asset:derived", /^\/brand\/derived\/.*$/, {
    ...produced,
    cacheControl: immutable,
    testId: "SP-25b",
  }),
  entry("asset:emailLogo", "/email/logo.png", {
    ...produced,
    cacheControl: revalidating,
    testId: "SP-25c",
  }),
  entry("asset:pwa", /^\/pwa\/.*\.png$/, {
    ...produced,
    cacheControl: revalidating,
    testId: "SP-25c",
  }),
  entry("asset:favicon", /^\/favicon(?:\.ico|-.*\.png)$/, {
    ...produced,
    cacheControl: revalidating,
    testId: "SP-25c",
  }),
  ...["/sw.js", "/manifest.webmanifest"].map((p) =>
    entry(`generated:${p}`, p, {
      source: "generated",
      kind: "static",
      exposure: "public-noindex",
      renderer: "static",
      xRobotsTag: null,
      cacheControl: "no-cache, no-store, must-revalidate",
      handoffWave: "W2a",
      servingAcceptanceWave: "W2a",
      completionWave: "W2a",
      testId: "SP-26/SP-27",
    }),
  ),
  ...["/robots.txt", "/sitemap.xml"].map((p) =>
    entry(`generated:${p}`, p, {
      source: "generated",
      kind: "static",
      exposure: "public-noindex",
      renderer: "static",
      xRobotsTag: null,
      handoffWave: "W2a",
      servingAcceptanceWave: "W2a",
      completionWave: "W2a",
      testId: "SP-22a/SP-23/SP-24",
    }),
  ),
  entry("recorded:existingInfrastructure", /^\/(?:assets\/.*|avatars\/.*|healthz|api(?:\/.*)?)$/, {
    source: "legacy-static",
    kind: "static",
    exposure: "public-noindex",
    renderer: "static",
    xRobotsTag: null,
    handoffWave: "none",
    servingAcceptanceWave: "none",
    completionWave: "none",
    testId: "record-only",
  }),
  entry("unknown:app", /^\/.*$/, {
    source: "proposed",
    xRobotsTag: "noindex",
    testId: "PF-10/SP-18",
  }),
];

export const assetProductionPolicy = {
  testId: "SP-25a",
  productionWave: "W0b",
  level: "A0",
  manifest: "brand/derivatives.manifest.json",
} as const;
export const matchServingEntry = (e: ServingEntry, pathname: string): boolean =>
  typeof e.match === "string" ? pathname === e.match : e.match.test(pathname);
export const findServingEntry = (pathname: string): ServingEntry | undefined =>
  servingPolicy.find((e) => matchServingEntry(e, pathname));

export function assertServingInvariants(entries: readonly ServingEntry[] = servingPolicy): void {
  const order = ["W0a", "W0b", "W1a", "W1b", "W2b", "W2a", "W2s", "W2c", "W2d", "W3a", "W9c"];
  for (const e of entries) {
    if (
      e.productionWave !== null &&
      (e.handoffWave !== e.servingAcceptanceWave ||
        !["W2a", "W2b"].includes(e.servingAcceptanceWave) ||
        order.indexOf(e.productionWave) < 0 ||
        order.indexOf(e.productionWave) > order.indexOf(e.servingAcceptanceWave))
    )
      throw new Error(`I-7: producer/serving separation ${e.id}`);
    if (
      e.sitemap &&
      (!["public", "legal"].includes(e.kind) ||
        e.exposure !== "public-indexable" ||
        e.status !== 200 ||
        !["canonical", "both"].includes(e.host) ||
        /noindex/.test(`${e.robotsMeta} ${e.xRobotsTag}`) ||
        e.canonical !== e.match)
    )
      throw new Error(`I-1/I-2: sitemap ${e.id}`);
    if (
      e.exposure === "private" &&
      (!e.xRobotsTag?.includes("noindex") ||
        (["auth", "transactional"].includes(e.kind) && e.swNavigateFallback))
    )
      throw new Error(`I-3: private ${e.id}`);
    if (e.exposure === "public-indexable" && /noindex/.test(`${e.robotsMeta} ${e.xRobotsTag}`))
      throw new Error(`I-6: public ${e.id}`);
  }
}

/** Disjoint interim Vite classes; new public pages stay soft-404 until their owners produce them. */
export type ViteHeaderClass = {
  id: string;
  pattern: string;
  headers: Readonly<Record<string, string>>;
};
export function viteHeaderClasses(): readonly ViteHeaderClass[] {
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const privatePattern = (s: string) =>
    s.replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`) + "/?";
  const headerSet = (e: ServingEntry) =>
    Object.fromEntries(
      [
        ["X-Robots-Tag", e.xRobotsTag],
        ["Cache-Control", e.cacheControl],
        ["Referrer-Policy", e.referrerPolicy],
      ].filter((pair): pair is [string, string] => pair[1] !== null),
    );
  const classes: ViteHeaderClass[] = servingPolicy
    .filter(
      (e) =>
        e.id !== "unknown:app" &&
        !["pricing", "howItWorks", "recorded:existingInfrastructure"].includes(e.id),
    )
    .map((e) => {
      let pattern =
        typeof e.match === "string"
          ? escape(e.match)
          : e.match.source.slice(1, -1).replaceAll("\\/", "/");
      // Include case/trailing variants for private headers without changing redirects or routing.
      if (e.exposure === "private" && typeof e.match === "string")
        pattern = privatePattern(pattern);
      // Public pages served by the SPA also answer with a trailing slash; keep the same headers.
      if (
        e.exposure !== "private" &&
        typeof e.match === "string" &&
        e.match !== "/" &&
        e.source === "routes.ts" &&
        !e.match.includes(".")
      )
        pattern += "/?";
      // Protect the cleanUrls destination without changing any adapter's routing.
      if (e.id === "standalone:studioLayout")
        pattern = privatePattern(escape("/studio-layout") + "(?:\\.html)?");
      if (e.id.startsWith("static:legal:"))
        pattern = escape(String(e.match).slice(0, -5)) + "(?:\\.html)?";
      const headers = headerSet(e);
      if (e.id === "asset:official") headers["Content-Type"] = "image/svg+xml";
      if (["asset:emailLogo", "asset:pwa"].includes(e.id)) headers["Content-Type"] = "image/png";
      return { id: e.id, pattern, headers };
    });
  // Split favicon types to prevent a duplicated header key or MIME ambiguity.
  const favicon = classes.findIndex((c) => c.id === "asset:favicon");
  classes.splice(
    favicon,
    1,
    {
      id: "asset:favicon:ico",
      pattern: "/favicon\\.ico",
      headers: {
        "X-Robots-Tag": "noindex",
        "Cache-Control": revalidating,
        "Content-Type": "image/x-icon",
      },
    },
    {
      id: "asset:favicon:png",
      pattern: "/favicon-.*\\.png",
      headers: {
        "X-Robots-Tag": "noindex",
        "Cache-Control": revalidating,
        "Content-Type": "image/png",
      },
    },
  );
  classes.push(
    { id: "recorded:assets", pattern: "/assets(?:/.*)?", headers: { "Cache-Control": immutable } },
    { id: "recorded:other", pattern: "/(?:avatars(?:/.*)?|healthz|api(?:/.*)?)", headers: {} },
  );
  const excluded = classes.map((c) => `(?:${c.pattern.replace(/^\//, "")})`).join("|");
  classes.push({
    id: "unknown:app",
    pattern: `/(?!(?:${excluded})$).*`,
    headers: { "X-Robots-Tag": "noindex" },
  });
  return classes;
}
