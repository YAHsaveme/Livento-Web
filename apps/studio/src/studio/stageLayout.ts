// Shared placement model of the 9:16 live frame. Units are % of the frame; (x_pct, y_pct) is the
// object's centre. Studio previews and the egress page both render through toCss, so they match.
export type StageObject = {
  x_pct: number;
  y_pct: number;
  w_pct: number;
  rotation_deg?: number;
  z?: number;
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
  return object;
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

// Back-to-front; equal z keeps the incoming order.
export function sortByZ<T extends { kind: StageObjectKind; object: StageObject }>(
  items: readonly T[],
): T[] {
  return [...items].sort((a, b) => stageZ(a.object, a.kind) - stageZ(b.object, b.kind));
}

export function orderTagScale(widthPct: number) {
  return widthPct / ORDER_TAG_REFERENCE_W_PCT;
}
