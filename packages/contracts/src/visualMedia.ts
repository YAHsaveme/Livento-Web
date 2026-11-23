import { filmManifest } from "./filmManifest.ts";

export type LiventoVisualTarget = "site" | "studio";
export type LiventoVisualScene = "assistant" | "hero" | "product" | "studio" | "world";

export type LiventoVisualAsset = {
  readonly id: string;
  readonly fileName: `${string}.webp`;
  readonly src: `/assets/livento/visual/${string}.webp`;
  readonly width: number;
  readonly height: number;
  readonly sha256: string;
  readonly scene: LiventoVisualScene;
  readonly targets: readonly LiventoVisualTarget[];
  readonly alt: string;
  readonly loading: "eager" | "lazy";
  readonly fetchPriority: "high" | "auto";
  readonly evidence: "illustrative";
  readonly proof: false;
  readonly disclosure: string;
  readonly fallback: {
    readonly kind: "luminous-material";
    readonly label: string;
  };
};

type VisualSource = Pick<
  LiventoVisualAsset,
  "id" | "width" | "height" | "sha256" | "scene" | "targets" | "alt"
> &
  Partial<Pick<LiventoVisualAsset, "loading">>;

const sceneTruth: Record<
  LiventoVisualScene,
  { readonly disclosure: string; readonly fallbackLabel: string }
> = {
  assistant: {
    disclosure: "Hình ảnh minh họa cho Trợ lý AI LIVENTO.",
    fallbackLabel: "Trợ lý AI LIVENTO",
  },
  hero: {
    disclosure:
      "Hình ảnh người dẫn và sản phẩm chỉ mang tính minh họa, không phải khách hàng thực tế.",
    fallbackLabel: "Không gian livestream LIVENTO",
  },
  product: {
    disclosure:
      "Hình ảnh sản phẩm chỉ mang tính minh họa, không phải bằng chứng đối tác hay doanh số.",
    fallbackLabel: "Sản phẩm minh họa",
  },
  studio: {
    disclosure:
      "Hình ảnh minh họa cho quy trình Studio, không phải số liệu hay kết quả vận hành thực tế.",
    fallbackLabel: "Không gian vận hành Studio",
  },
  world: {
    disclosure: "Hình ảnh minh họa cho không gian thương hiệu LIVENTO.",
    fallbackLabel: "Không gian LIVENTO",
  },
};

function defineVisualAsset(source: VisualSource): LiventoVisualAsset {
  const loading = source.loading ?? "lazy";
  const truth = sceneTruth[source.scene];
  return {
    ...source,
    fileName: `${source.id}.webp`,
    src: `/assets/livento/visual/${source.id}.webp`,
    loading,
    fetchPriority: loading === "eager" ? "high" : "auto",
    evidence: "illustrative",
    proof: false,
    disclosure: truth.disclosure,
    fallback: { kind: "luminous-material", label: truth.fallbackLabel },
  };
}

const siteOnly = ["site"] as const;
const studioOnly = ["studio"] as const;
const siteAndStudio = ["site", "studio"] as const;

export const liventoVisualAssets: readonly LiventoVisualAsset[] = [
  defineVisualAsset({
    id: "assistant-chat-panel",
    width: 720,
    height: 478,
    sha256: "20B4D94DB53B671AB56A88EB28720C124D56AC9BC957575874C34A5CC797D577",
    scene: "assistant",
    targets: siteAndStudio,
    alt: "Quả cầu Trợ lý AI LIVENTO bên cạnh bảng hội thoại bằng kính xanh",
  }),
  defineVisualAsset({
    id: "assistant-orb-energy",
    width: 720,
    height: 478,
    sha256: "39A9666750AF6CFDED6C396E1A509A7C15D469EEEB14995DC0FF72A192A34C31",
    scene: "assistant",
    targets: siteAndStudio,
    alt: "Quả cầu Trợ lý AI LIVENTO phát sáng trên bệ kính",
  }),
  defineVisualAsset({
    id: "assistant-orb-hero",
    width: 720,
    height: 478,
    sha256: "A1FF149B01B310B4E9F25D42952B5B7ED44E5008397DC5D7AE43925CF29C5EBD",
    scene: "assistant",
    targets: siteAndStudio,
    alt: "Quả cầu Trợ lý AI LIVENTO được bao quanh bởi dải sáng",
  }),
  defineVisualAsset({
    id: "assistant-orb-soft",
    width: 720,
    height: 478,
    sha256: "12F3B6596E738F86DD0C2BB885647E2FBB3E8843758109F59E15457EBF5C378F",
    scene: "assistant",
    targets: siteAndStudio,
    alt: "Quả cầu Trợ lý AI LIVENTO trong không gian kính dịu sáng",
  }),
  defineVisualAsset({
    id: "hero-beauty-host",
    width: 720,
    height: 403,
    sha256: "BA8B0D319FC6C604A88ACF65C0A802CE65C2122E1A26180DDE4C53CDBDA19F42",
    scene: "hero",
    targets: siteOnly,
    alt: "Người dẫn AI minh họa đang giới thiệu bộ sản phẩm làm đẹp",
  }),
  defineVisualAsset({
    id: "hero-fashion-host",
    width: 720,
    height: 478,
    sha256: "678FB18FB2DA349091378DA6763F8B7318968B808E9BAC84B78BE61C5BE68010",
    scene: "hero",
    targets: siteOnly,
    alt: "Người dẫn AI minh họa đang giới thiệu trang phục trong studio",
  }),
  defineVisualAsset({
    id: "hero-food-host",
    width: 720,
    height: 478,
    sha256: "BEF98E5EF19E09FDD524B8A14497A92C9031E16C6D13C3CD23375131F871AA02",
    scene: "hero",
    targets: siteOnly,
    alt: "Người dẫn AI minh họa đang giới thiệu sản phẩm thực phẩm",
  }),
  defineVisualAsset({
    id: "hero-home-kitchen-host",
    width: 720,
    height: 478,
    sha256: "1E759B1CAE4316C8C9A85DFBD36E421E46F3C6EA9205F9D14DED36C4C1D3BFBE",
    scene: "hero",
    targets: siteOnly,
    alt: "Người dẫn AI minh họa đang giới thiệu đồ dùng nhà bếp",
  }),
  defineVisualAsset({
    id: "hero-tech-host",
    width: 720,
    height: 478,
    sha256: "6C4ABA2667793571651D4A9FBB852EB0B6127D708570E9A33C10000CCB252B62",
    scene: "hero",
    targets: siteOnly,
    alt: "Người dẫn AI minh họa đang giới thiệu phụ kiện công nghệ",
  }),
  defineVisualAsset({
    id: "product-beauty-stilllife",
    width: 720,
    height: 404,
    sha256: "73C558238FAF011B473FCDF42D09C847BDEB019162B45A83E7FAEBEEB08BDCE2",
    scene: "product",
    targets: siteAndStudio,
    alt: "Bộ sản phẩm làm đẹp minh họa trên các bệ kính xanh",
  }),
  defineVisualAsset({
    id: "product-fashion-stilllife",
    width: 720,
    height: 478,
    sha256: "5D8AADD31578733452872220AD71024B2B6DD47AF34527E002E054BC9EBEABF4",
    scene: "product",
    targets: siteAndStudio,
    alt: "Trang phục và phụ kiện minh họa trong không gian trưng bày xanh",
  }),
  defineVisualAsset({
    id: "product-multi-category-showroom",
    width: 720,
    height: 478,
    sha256: "2F4E820E680BE5B1C716E11B3076B6F78D4DCE20BFA428C1DE45A97292043D0C",
    scene: "product",
    targets: siteAndStudio,
    alt: "Nhiều nhóm sản phẩm minh họa trong phòng trưng bày LIVENTO",
  }),
  defineVisualAsset({
    id: "studio-ai-host-voice",
    width: 720,
    height: 449,
    sha256: "9431CD405906B35BE6AF052F053B8E91CC513E8D369C082B50C35DADE9D1BA1A",
    scene: "studio",
    targets: studioOnly,
    alt: "Màn hình minh họa chọn người dẫn AI và giọng nói trong Studio",
  }),
  defineVisualAsset({
    id: "studio-analytics",
    width: 720,
    height: 449,
    sha256: "748E838AE32F838EE2F3995049C3F737026AED64076225859ABA3FDFACDF8197",
    scene: "studio",
    targets: studioOnly,
    alt: "Bảng phân tích minh họa bằng kính xanh trong không gian Studio",
  }),
  defineVisualAsset({
    id: "studio-fashion-operator",
    width: 720,
    height: 478,
    sha256: "AC9CFC44CCC51E6B0F2B700511C993F15E8864131E4FD2AD8495857A47E59FC8",
    scene: "studio",
    targets: studioOnly,
    alt: "Người vận hành minh họa đang chuẩn bị phiên livestream thời trang",
  }),
  defineVisualAsset({
    id: "studio-live-control",
    width: 720,
    height: 449,
    sha256: "FF8CF1208D8570A0FE1194A892993BA8227C84675BE8EF162F25393E41096748",
    scene: "studio",
    targets: studioOnly,
    alt: "Người vận hành minh họa trước màn hình điều khiển livestream",
  }),
  defineVisualAsset({
    id: "studio-operator-commerce",
    width: 720,
    height: 403,
    sha256: "9CE7984A036E58FB143D76518F1D12AD21ACC154220838CEF74675050051D081",
    scene: "studio",
    targets: studioOnly,
    alt: "Không gian vận hành thương mại minh họa với người dẫn AI",
  }),
  defineVisualAsset({
    id: "studio-script-products",
    width: 720,
    height: 449,
    sha256: "CBED89E91B8C691F1A8919DC256AAFF88F2F2DE270DD87E1F573D1FB1BB19A44",
    scene: "studio",
    targets: studioOnly,
    alt: "Màn hình kịch bản và sản phẩm minh họa trong Studio LIVENTO",
  }),
  defineVisualAsset({
    id: "world-cloud-pavilion",
    width: 720,
    height: 478,
    sha256: "ED8B75B4AD1AA6F6F5AAA3A63E6025F9CE91DD84EE38373EA2E7BDFB9BECD782",
    scene: "world",
    targets: siteAndStudio,
    alt: "Không gian kính LIVENTO trên tầng mây sáng",
  }),
  defineVisualAsset({
    id: "world-fashion-showroom",
    width: 720,
    height: 478,
    sha256: "86C0ECE1E59719978CA3E2F60C44384D7ABC55AC6618EBAE8BB5748D01F5854E",
    scene: "world",
    targets: siteAndStudio,
    alt: "Phòng trưng bày thời trang minh họa trong thế giới LIVENTO",
  }),
  defineVisualAsset({
    id: "world-luminous-cloud-stage",
    width: 720,
    height: 478,
    sha256: "6F8938CCF46221E95827219AE4EE53C699B0E93F18868FE5207E7661A5A523AB",
    scene: "world",
    targets: siteAndStudio,
    alt: "Sân khấu mây phát sáng với dải lụa kính LIVENTO",
  }),
  defineVisualAsset({
    id: "world-luminous-terrace",
    width: 720,
    height: 404,
    sha256: "2C647E9F0ABFE9B23F106B3F19AB61C981A36ACA37EBFE0528124FF5D78F63D9",
    scene: "world",
    targets: siteAndStudio,
    alt: "Sân hiên phát sáng nhìn ra biển mây trong thế giới LIVENTO",
  }),
  defineVisualAsset({
    id: "world-midnight-portal",
    width: 720,
    height: 478,
    sha256: "A893753B27FEAD3B83E7EC8BF9E455F9AC5F68B415D1F724104D39A4A4450588",
    scene: "world",
    targets: siteAndStudio,
    alt: "Cổng không gian xanh đêm với những dải sáng LIVENTO",
  }),
  defineVisualAsset({
    id: "world-starry-terrace",
    width: 720,
    height: 478,
    sha256: "4247D967A520AB923F3BA9FAE72F7EF07D40C57EB3FC9F3329EFF58FABECA064",
    scene: "world",
    targets: siteAndStudio,
    alt: "Sân hiên xanh thẫm dưới bầu trời sao trong thế giới LIVENTO",
  }),
];

export type LiventoFilmSource = {
  readonly src: `/assets/livento/film/${string}.${"mp4" | "webm"}`;
  readonly type: "video/webm" | "video/mp4";
  readonly bytes: number;
  readonly sha256: string;
};

export type LiventoFilmRendition = {
  readonly orientation: "landscape" | "portrait";
  readonly media: string;
  readonly width: number;
  readonly height: number;
  readonly poster: `/assets/livento/film/${string}.webp`;
  readonly posterSha256: string;
  readonly sources: readonly LiventoFilmSource[];
};

export type LiventoCinematicMedia = {
  readonly id: "hero-cinematic" | "product-studio-cinematic";
  readonly kind: "ambient-loop" | "story-film";
  readonly src: LiventoFilmSource["src"];
  readonly poster: LiventoFilmRendition["poster"];
  readonly sha256: string;
  readonly posterSha256: string;
  readonly width: number;
  readonly height: number;
  readonly durationSeconds: number;
  readonly seamSsim: number;
  readonly fps: number;
  readonly hasAudio: false;
  readonly renditions: readonly [LiventoFilmRendition, LiventoFilmRendition];
  readonly targets: readonly LiventoVisualTarget[];
  readonly loading: "idle-after-load" | "below-fold-intersection";
  readonly preload: "none";
  readonly autoPlay: true;
  readonly muted: true;
  readonly loop: true;
  readonly playsInline: true;
  readonly mobile: "portrait-rendition";
  readonly reducedMotion: "poster";
  readonly saveData: "poster";
  readonly fallbackAssetId: string;
};

function defineFilm(cut: "hero" | "story"): LiventoCinematicMedia {
  const landscape = filmManifest[`${cut}-landscape`];
  const portrait = filmManifest[`${cut}-portrait`];
  const renditions = [landscape, portrait].map((entry, index): LiventoFilmRendition => ({
    orientation: index === 0 ? "landscape" : "portrait",
    media: index === 0 ? "(min-width: 768px)" : "(max-width: 767px)",
    width: entry.width,
    height: entry.height,
    poster: entry.poster.path.replace(/^public/, "") as LiventoFilmRendition["poster"],
    posterSha256: entry.poster.sha256,
    sources: (["webm", "mp4"] as const).map((kind) => ({
      src: entry[kind].path.replace(/^public/, "") as LiventoFilmSource["src"],
      type: kind === "webm" ? "video/webm" : "video/mp4",
      bytes: entry[kind].bytes,
      sha256: entry[kind].sha256,
    })),
  })) as [LiventoFilmRendition, LiventoFilmRendition];
  return {
    id: cut === "hero" ? "hero-cinematic" : "product-studio-cinematic",
    kind: cut === "hero" ? "ambient-loop" : "story-film",
    src: renditions[0].sources[1]!.src,
    sha256: landscape.mp4.sha256,
    poster: renditions[0].poster,
    posterSha256: landscape.poster.sha256,
    width: landscape.width,
    height: landscape.height,
    durationSeconds: landscape.durationSeconds,
    seamSsim: Math.min(landscape.seamSsim, portrait.seamSsim),
    fps: landscape.fps,
    hasAudio: false,
    renditions,
    targets: siteOnly,
    loading: cut === "hero" ? "idle-after-load" : "below-fold-intersection",
    preload: "none",
    autoPlay: true,
    muted: true,
    loop: true,
    playsInline: true,
    mobile: "portrait-rendition",
    reducedMotion: "poster",
    saveData: "poster",
    fallbackAssetId: cut === "hero" ? "hero-beauty-host" : "product-multi-category-showroom",
  };
}

export const cinematicMedia: readonly LiventoCinematicMedia[] = [defineFilm("hero"), defineFilm("story")];

export function findLiventoVisualAsset(id: string): LiventoVisualAsset | undefined {
  return liventoVisualAssets.find((asset) => asset.id === id);
}

export function findLiventoCinematicMedia(id: string): LiventoCinematicMedia | undefined {
  return cinematicMedia.find((media) => media.id === id);
}
