// Independent acceptance oracle transcribed from frozen v8.2 §4.6.2, not generated from implementation.
export const privateCases = [
  {
    id: "PF-01",
    paths: ["/dang-nhap", "/dang-ky", "/tham-gia", "/quen-mat-khau"],
    robots: "noindex, nofollow",
  },
  {
    id: "PF-02",
    paths: ["/thanh-toan", "/thanh-toan/ket-qua"],
    robots: "noindex, nofollow",
    cache: "no-store",
  },
  {
    id: "PF-03",
    paths: ["/tiktok/oauth/callback", "/platforms/oauth/callback"],
    robots: "noindex, nofollow",
    cache: "no-store",
    referrer: "no-referrer",
  },
  { id: "PF-04", paths: ["/studio", "/studio/anything"], robots: "noindex, nofollow" },
  { id: "PF-05", paths: ["/van-hanh-ai"], robots: "noindex, nofollow" },
  { id: "PF-06", paths: ["/quan-tri-he-thong"], flag: "on", robots: "noindex, nofollow" },
  { id: "PF-07", paths: ["/quan-tri-he-thong"], flag: "off", robots: "noindex, nofollow" },
  {
    id: "PF-08",
    paths: ["/studio-layout.html"],
    robots: "noindex, nofollow",
    cache: "no-store",
    referrer: "no-referrer",
    static: true,
  },
  { id: "PF-10", paths: ["/no-such-page"], robots: "noindex" },
];
export const publicPaths = ["/", "/ve-livento", "/bao-mat", "/dieu-khoan", "/lien-he", "/tro-giup"];
// Indexable (no X-Robots-Tag) but not listed in the sitemap.
export const indexableNotInSitemap = ["/san-pham", "/kol-ai", "/tai-ung-dung"];
// Trailing-slash variants answer with the same headers as the canonical public pages.
export const trailingSlashPaths = [
  ...publicPaths.filter((p) => p !== "/"),
  ...indexableNotInSitemap,
].map((p) => `${p}/`);
export const legalPaths = ["privacy", "terms", "data-deletion", "deletion"].map(
  (p) => `/legal/${p}.html`,
);
export const queries = ["", "?code=SYNTHETIC&state=SYNTHETIC&returnTo=%2Fstudio"];
