// Shared placement model of the 9:16 live frame. Units are % of the frame; (x_pct, y_pct) is the
// object's centre. Studio previews and the egress page both render through toCss, so they match.
export type StageObject = {
  x_pct: number;
  y_pct: number;
  w_pct: number;
  rotation_deg?: number;
  z?: number;
  // Pictures only: edges of the source cut away (non-destructive). w_pct is the visible width.
  crop?: StageCrop;
};

// Percent of the source picture cut from each edge. At least 10% stays visible on each axis.
export type StageCrop = {
  left_pct: number;
  top_pct: number;
  right_pct: number;
  bottom_pct: number;
};

// How a full-frame picture (the background, or an overlay with no placement) sits in the frame:
// CSS object-fit + object-position, then a zoom about that same point. Being relative to the frame
// and the picture, it holds for every canvas format and output resolution.
export type FrameFitMode = "cover" | "contain";
export type FrameFit = {
  mode: FrameFitMode;
  zoom: number;
  focus_x_pct: number;
  focus_y_pct: number;
};

export const CROP_EDGE_MAX_PCT = 90;
export const FIT_ZOOM_MIN = 1;
export const FIT_ZOOM_MAX = 4;
// What the page draws when no fit is saved: the background fills the frame, an overlay shows whole.
export const DEFAULT_FIT: Record<"background" | "overlay", FrameFit> = {
  background: { mode: "cover", zoom: 1, focus_x_pct: 50, focus_y_pct: 50 },
  overlay: { mode: "contain", zoom: 1, focus_x_pct: 50, focus_y_pct: 50 },
};

export type StageObjectKind =
  "background" | "avatar" | "overlay" | "sticker" | "image" | "order_tag";
export type StageOverlayKind = Extract<StageObjectKind, "overlay" | "sticker" | "image">;

// Mirrors the static z-index scale in studio-layout.scss (shared with the Studio editor preview); keep the two in step.
export const DEFAULT_Z: Record<StageObjectKind, number> = {
  background: 0,
  avatar: 30,
  overlay: 40,
  sticker: 40,
  image: 40,
  order_tag: 70,
};

// Natural width of the order-code card on a 9:16 frame (measured 59-61% for 3-4 character codes);
// w_pct equal to this renders it at its CSS size, so w_pct / ORDER_TAG_REFERENCE_W_PCT is the scale.
export const ORDER_TAG_REFERENCE_W_PCT = 60;

export type StageCss = {
  left: string;
  top: string;
  width: string;
  transform: string;
  zIndex: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function finiteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

// Returns undefined unless x, y and w are finite numbers, so the caller falls back to the layout
// it had before placement existed. Out-of-range values clamp; unusable rotation/z are dropped.
export function parseStageObject(raw: unknown): StageObject | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const source = raw as Record<string, unknown>;
  if (!finiteNumber(source.x_pct) || !finiteNumber(source.y_pct) || !finiteNumber(source.w_pct)) {
    return undefined;
  }
  const object: StageObject = {
    x_pct: clamp(source.x_pct, -20, 120),
    y_pct: clamp(source.y_pct, -20, 120),
    w_pct: clamp(source.w_pct, 2, 200),
  };
  if (finiteNumber(source.rotation_deg))
    object.rotation_deg = clamp(source.rotation_deg, -180, 180);
  if (finiteNumber(source.z)) object.z = Math.round(clamp(source.z, 0, 99));
  const crop = parseStageCrop(source.crop);
  if (crop) object.crop = crop;
  return object;
}

// Undefined for anything unusable or for a crop that cuts nothing. An axis cut past the limit is
// scaled back so the picture never disappears.
export function parseStageCrop(raw: unknown): StageCrop | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const source = raw as Record<string, unknown>;
  const edge = (value: unknown) =>
    finiteNumber(value) ? clamp(value, 0, CROP_EDGE_MAX_PCT) : undefined;
  const [left, top, right, bottom] = [
    source.left_pct,
    source.top_pct,
    source.right_pct,
    source.bottom_pct,
  ].map(edge);
  if (left === undefined || top === undefined || right === undefined || bottom === undefined) {
    return undefined;
  }
  if (left + top + right + bottom === 0) return undefined;
  const fitAxis = (a: number, b: number) => {
    const sum = a + b;
    return sum > CROP_EDGE_MAX_PCT
      ? [(a * CROP_EDGE_MAX_PCT) / sum, (b * CROP_EDGE_MAX_PCT) / sum]
      : [a, b];
  };
  const [l, r] = fitAxis(left, right);
  const [t, b] = fitAxis(top, bottom);
  return { left_pct: l, top_pct: t, right_pct: r, bottom_pct: b };
}

// Undefined unless the mode is known (the page then keeps its default); zoom and focus clamp.
export function parseFrameFit(raw: unknown): FrameFit | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const source = raw as Record<string, unknown>;
  if (source.mode !== "cover" && source.mode !== "contain") return undefined;
  return {
    mode: source.mode,
    zoom: finiteNumber(source.zoom) ? clamp(source.zoom, FIT_ZOOM_MIN, FIT_ZOOM_MAX) : 1,
    focus_x_pct: finiteNumber(source.focus_x_pct) ? clamp(source.focus_x_pct, 0, 100) : 50,
    focus_y_pct: finiteNumber(source.focus_y_pct) ? clamp(source.focus_y_pct, 0, 100) : 50,
  };
}

export type FitCss = {
  objectFit: FrameFitMode;
  objectPosition: string;
  transform: string;
  transformOrigin: string;
};

// The focus point is both where the picture is anchored and the centre of the zoom, so zooming
// never slides the part the owner chose out of view.
export function fitCss(fit: FrameFit): FitCss {
  const at = `${fit.focus_x_pct}% ${fit.focus_y_pct}%`;
  return {
    objectFit: fit.mode,
    objectPosition: at,
    transform: `scale(${fit.zoom})`,
    transformOrigin: at,
  };
}

export type CropCss = { clipPath: string; transform: string; transformOrigin: string };

// The media keeps its natural box; the clip hides the cut edges and the transform centres and
// enlarges what is left so it spans the object's width. Pure CSS: no natural size is needed, so the
// editor and the egress page cannot disagree.
export function cropCss(crop: StageCrop): CropCss {
  const l = crop.left_pct / 100;
  const t = crop.top_pct / 100;
  const r = crop.right_pct / 100;
  const b = crop.bottom_pct / 100;
  const scale = 1 / (1 - l - r);
  const dx = (-(l - r) / 2) * 100;
  const dy = (-(t - b) / 2) * 100;
  return {
    clipPath: `inset(${crop.top_pct}% ${crop.right_pct}% ${crop.bottom_pct}% ${crop.left_pct}%)`,
    transform: `scale(${scale}) translate(${dx}%, ${dy}%)`,
    transformOrigin: "50% 50%",
  };
}

// Height of the visible part relative to the media's natural box height (the object's wrapper).
export function cropHeightRatio(crop: StageCrop | undefined) {
  if (!crop) return 1;
  return (100 - crop.top_pct - crop.bottom_pct) / (100 - crop.left_pct - crop.right_pct);
}

export function parseOverlayKind(raw: unknown): StageOverlayKind {
  return raw === "sticker" || raw === "image" ? raw : "overlay";
}

export function stageZ(object: StageObject | undefined, kind: StageObjectKind) {
  return object?.z ?? DEFAULT_Z[kind];
}

export function toCss(object: StageObject, kind: StageObjectKind): StageCss {
  return {
    left: `${object.x_pct}%`,
    top: `${object.y_pct}%`,
    width: `${object.w_pct}%`,
    transform: `translate(-50%, -50%) rotate(${object.rotation_deg ?? 0}deg)`,
    zIndex: stageZ(object, kind),
  };
}

export type StageLayer = {
  kind: StageObjectKind;
  object: StageObject | null;
  // A full-frame overlay in the editor can have geometry for its drag handles before it is placed.
  fullFrame?: boolean;
};

function stageTieOrder(item: StageLayer) {
  if (item.kind === "avatar") return 0;
  return item.fullFrame ? 1 : 2;
}

// The live cast comes before full-frame overlays, then placed overlays. Within each group,
// equal z keeps attachment order, even when the editor has measured a full-frame overlay.
export function sortByZ<T extends StageLayer>(items: readonly T[]): T[] {
  return [...items].sort(
    (a, b) =>
      stageZ(a.object ?? undefined, a.kind) - stageZ(b.object ?? undefined, b.kind) ||
      stageTieOrder(a) - stageTieOrder(b),
  );
}

export function orderTagScale(widthPct: number) {
  return widthPct / ORDER_TAG_REFERENCE_W_PCT;
}
