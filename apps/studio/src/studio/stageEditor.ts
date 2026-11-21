// Pure model of the Studio stage editor: pointer geometry, quick actions, and how saved layouts map
// onto draggable objects. Units are % of the live frame, the same as studio/stageLayout.ts.
import { DEFAULT_AVATAR_PLACEMENT, placementRect } from "../chromaKey.ts";
import type { SessionAssetAttachment } from "../types.ts";
import {
  DEFAULT_Z,
  ORDER_TAG_REFERENCE_W_PCT,
  parseOverlayKind,
  parseStageObject,
  stageZ,
  type StageObject,
  type StageObjectKind,
  type StageOverlayKind,
} from "./stageLayout.ts";
import { studioCanvasFormats, type StudioCanvasFormat } from "./studioComposition.ts";

export type Point = { x: number; y: number };
export type FrameRect = { left: number; top: number; width: number; height: number };

// LiveAvatar's portrait video is 987x1594; the keyed avatar keeps that aspect on the live frame, so
// the editor draws the avatar's box with it.
export const AVATAR_VIDEO_SIZE = { width: 987, height: 1594 };

export const SNAP_CENTER_PCT = 1.5;
export const SNAP_ANGLE_DEG = 3;
export const NUDGE_PCT = 1;
export const QUICK_X = { center: 50, left: 28, right: 72 } as const;
export const SCALE_UP = 1.25;
export const SCALE_DOWN = 0.8;
export const STICKER_DEFAULT_W_PCT = 30;
export const IMAGE_DEFAULT_W_PCT = 60;

const MAX_Z = 99;
const round2 = (value: number) => Math.round(value * 100) / 100;

export function frameSize(format: StudioCanvasFormat) {
  const ratio = studioCanvasFormats.find((item) => item.id === format)?.aspectRatio ?? "9 / 16";
  const [width, height] = ratio.split("/").map(Number);
  return { width, height };
}

// Clamps to the contract limits, rounds to 2 decimals and always carries rotation and z, which is
// the shape both the asset layout and metadata.studio_layout are saved in.
export function normalizeObject(object: StageObject, kind: StageObjectKind): StageObject {
  const parsed = parseStageObject(object) ?? object;
  return {
    x_pct: round2(parsed.x_pct),
    y_pct: round2(parsed.y_pct),
    w_pct: round2(parsed.w_pct),
    rotation_deg: round2(parsed.rotation_deg ?? 0),
    z: stageZ(parsed, kind),
  };
}

export function sameObject(a: StageObject, b: StageObject) {
  return (
    a.x_pct === b.x_pct &&
    a.y_pct === b.y_pct &&
    a.w_pct === b.w_pct &&
    (a.rotation_deg ?? 0) === (b.rotation_deg ?? 0) &&
    a.z === b.z
  );
}

// Where the keyed avatar sits with no saved layout: the chroma defaults, bottom-anchored.
export function defaultAvatarObject(format: StudioCanvasFormat): StageObject {
  const frame = frameSize(format);
  const rect = placementRect(
    AVATAR_VIDEO_SIZE.width,
    AVATAR_VIDEO_SIZE.height,
    frame.width,
    frame.height,
    DEFAULT_AVATAR_PLACEMENT,
  );
  return {
    x_pct: round2(((rect.x + rect.width / 2) / frame.width) * 100),
    y_pct: round2(((rect.y + rect.height / 2) / frame.height) * 100),
    w_pct: DEFAULT_AVATAR_PLACEMENT.widthPct,
  };
}

// The order card's CSS band as a placement: centred on where it is drawn, at its natural size.
export function orderTagDefaultObject(frame: FrameRect, card: FrameRect): StageObject {
  return {
    x_pct: round2(((card.left + card.width / 2 - frame.left) / frame.width) * 100),
    y_pct: round2(((card.top + card.height / 2 - frame.top) / frame.height) * 100),
    w_pct: ORDER_TAG_REFERENCE_W_PCT,
  };
}

// Gestures -------------------------------------------------------------------------------------

export function snapCenterX(x: number) {
  return Math.abs(x - 50) <= SNAP_CENTER_PCT ? 50 : x;
}

function centerPoint(frame: FrameRect, object: StageObject): Point {
  return {
    x: frame.left + (frame.width * object.x_pct) / 100,
    y: frame.top + (frame.height * object.y_pct) / 100,
  };
}

export function moveObject(
  start: StageObject,
  frame: FrameRect,
  from: Point,
  to: Point,
  kind: StageObjectKind,
): StageObject {
  if (frame.width <= 0 || frame.height <= 0) return start;
  const dx = ((to.x - from.x) / frame.width) * 100;
  const dy = ((to.y - from.y) / frame.height) * 100;
  return normalizeObject(
    { ...start, x_pct: snapCenterX(start.x_pct + dx), y_pct: start.y_pct + dy },
    kind,
  );
}

export function scaleObject(start: StageObject, factor: number, kind: StageObjectKind) {
  return normalizeObject({ ...start, w_pct: start.w_pct * factor }, kind);
}

// A corner handle scales about the centre by how much farther the pointer is than where it began.
export function resizeObject(
  start: StageObject,
  frame: FrameRect,
  from: Point,
  to: Point,
  kind: StageObjectKind,
): StageObject {
  const center = centerPoint(frame, start);
  const before = Math.hypot(from.x - center.x, from.y - center.y);
  if (before < 1) return start;
  return scaleObject(start, Math.hypot(to.x - center.x, to.y - center.y) / before, kind);
}

export function normalizeAngle(deg: number) {
  return ((((deg + 180) % 360) + 360) % 360) - 180;
}

// Straight (0, 90, 180) is sticky within a few degrees so an object is easy to put back upright.
export function snapAngle(deg: number) {
  const nearest = Math.round(deg / 90) * 90;
  return Math.abs(deg - nearest) <= SNAP_ANGLE_DEG ? nearest : deg;
}

export function rotateObject(
  start: StageObject,
  frame: FrameRect,
  from: Point,
  to: Point,
  kind: StageObjectKind,
): StageObject {
  const center = centerPoint(frame, start);
  const angle = (point: Point) => Math.atan2(point.y - center.y, point.x - center.x);
  const turned = ((angle(to) - angle(from)) * 180) / Math.PI;
  const rotation = snapAngle(normalizeAngle((start.rotation_deg ?? 0) + turned));
  return normalizeObject({ ...start, rotation_deg: rotation }, kind);
}

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

export function isArrowKey(key: string) {
  return key in ARROWS;
}

export function nudgeObject(object: StageObject, key: string, kind: StageObjectKind): StageObject {
  const direction = ARROWS[key];
  if (!direction) return object;
  return normalizeObject(
    {
      ...object,
      x_pct: object.x_pct + direction.x * NUDGE_PCT,
      y_pct: object.y_pct + direction.y * NUDGE_PCT,
    },
    kind,
  );
}

// Quick actions -------------------------------------------------------------------------------

export type QuickAction =
  "center" | "left" | "right" | "bigger" | "smaller" | "forward" | "backward";

// One step up lands just above the nearest object that is at or over this one (a tie counts), so a
// single click really passes a neighbour even when their z values are far apart.
export function raiseZ(z: number, others: readonly number[]) {
  const over = others.filter((other) => other >= z);
  return over.length ? Math.min(MAX_Z, Math.min(...over) + 1) : z;
}

export function lowerZ(z: number, others: readonly number[]) {
  const under = others.filter((other) => other <= z);
  return under.length ? Math.max(0, Math.max(...under) - 1) : z;
}

export function applyQuickAction(
  action: QuickAction,
  object: StageObject,
  kind: StageObjectKind,
  otherZ: readonly number[],
): StageObject {
  const z = stageZ(object, kind);
  switch (action) {
    case "center":
    case "left":
    case "right":
      return normalizeObject({ ...object, x_pct: QUICK_X[action] }, kind);
    case "bigger":
      return scaleObject(object, SCALE_UP, kind);
    case "smaller":
      return scaleObject(object, SCALE_DOWN, kind);
    case "forward":
      return normalizeObject({ ...object, z: raiseZ(z, otherZ) }, kind);
    case "backward":
      return normalizeObject({ ...object, z: lowerZ(z, otherZ) }, kind);
  }
}

// Saved layouts -------------------------------------------------------------------------------

export type StudioLayoutKey = "avatar" | "order_tag";
export type StudioLayout = Partial<Record<StudioLayoutKey, StageObject>>;
// null removes the saved placement, so the object returns to its default.
export type StudioLayoutPatch = Partial<Record<StudioLayoutKey, StageObject | null>>;

export function readStudioLayout(metadata?: Record<string, unknown>): StudioLayout {
  const raw = metadata?.studio_layout;
  if (typeof raw !== "object" || raw === null) return {};
  const source = raw as Record<string, unknown>;
  const layout: StudioLayout = {};
  const avatar = parseStageObject(source.avatar);
  const orderTag = parseStageObject(source.order_tag);
  if (avatar) layout.avatar = avatar;
  if (orderTag) layout.order_tag = orderTag;
  return layout;
}

// The API replaces the whole metadata, so this keeps every other key and every other object of
// studio_layout, and applies only the patch on top of the metadata it is given.
export function mergeStudioLayout(
  metadata: Record<string, unknown> | undefined,
  patch: StudioLayoutPatch,
): Record<string, unknown> {
  const { studio_layout: previous, ...rest } = metadata ?? {};
  const layout: Record<string, unknown> =
    typeof previous === "object" && previous !== null ? { ...previous } : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete layout[key];
    else if (value) layout[key] = value;
  }
  return Object.keys(layout).length ? { ...rest, studio_layout: layout } : rest;
}

// Draggable objects ---------------------------------------------------------------------------

export type EditorObject = {
  id: string;
  kind: StageObjectKind;
  label: string;
  // null only for the order card before its CSS band has been measured.
  object: StageObject | null;
  // A placement is saved for it (otherwise it shows at its default).
  placed: boolean;
  editable: boolean;
  removable: boolean;
  source:
    | { type: "studio"; key: StudioLayoutKey }
    | { type: "asset"; attachment: SessionAssetAttachment };
};

const OVERLAY_LABEL: Record<StageOverlayKind, string> = {
  overlay: "Lớp phủ",
  sticker: "Sticker",
  image: "Ảnh",
};

// Overlays without a usable layout fill the frame, exactly as the live page draws them.
export function flatOverlayAssets(assets: readonly SessionAssetAttachment[]) {
  return assets.filter(
    (item) => item.role === "overlay" && !parseStageObject(item.playback_config?.layout),
  );
}

export function buildEditorObjects(input: {
  assets: readonly SessionAssetAttachment[];
  studioLayout: StudioLayout;
  canvasFormat: StudioCanvasFormat;
  orderTagDefault: StageObject | null;
  studioEditable: boolean;
  assetsEditable: boolean;
  assetsRemovable: boolean;
}): EditorObject[] {
  const { studioLayout } = input;
  const objects: EditorObject[] = [
    {
      id: "avatar",
      kind: "avatar",
      label: "Người dẫn AI",
      object: studioLayout.avatar ?? defaultAvatarObject(input.canvasFormat),
      placed: Boolean(studioLayout.avatar),
      editable: input.studioEditable,
      removable: false,
      source: { type: "studio", key: "avatar" },
    },
    {
      id: "order_tag",
      kind: "order_tag",
      label: "Thẻ mã đơn",
      object: studioLayout.order_tag ?? input.orderTagDefault,
      placed: Boolean(studioLayout.order_tag),
      editable: input.studioEditable,
      removable: false,
      source: { type: "studio", key: "order_tag" },
    },
  ];
  const counts: Partial<Record<StageOverlayKind, number>> = {};
  for (const attachment of input.assets) {
    if (attachment.role !== "overlay") continue;
    const object = parseStageObject(attachment.playback_config?.layout);
    if (!object) continue;
    const kind = parseOverlayKind(attachment.playback_config?.layout?.kind);
    const index = (counts[kind] = (counts[kind] ?? 0) + 1);
    objects.push({
      id: attachment.id,
      kind,
      label: `${OVERLAY_LABEL[kind]} ${index}`,
      object,
      placed: true,
      editable: input.assetsEditable,
      removable: input.assetsRemovable,
      source: { type: "asset", attachment },
    });
  }
  return objects;
}

export function zOf(entry: Pick<EditorObject, "object" | "kind">) {
  return stageZ(entry.object ?? undefined, entry.kind);
}

export function otherZs(objects: readonly EditorObject[], id: string) {
  return objects.filter((entry) => entry.id !== id).map(zOf);
}

// A new picture goes in the middle of the frame, above the pictures added before it.
export function defaultPlacedObject(
  kind: Extract<StageOverlayKind, "sticker" | "image">,
  objects: readonly EditorObject[],
): StageObject {
  const pictureZ = objects.filter((entry) => entry.source.type === "asset").map(zOf);
  return normalizeObject(
    {
      x_pct: 50,
      y_pct: 50,
      w_pct: kind === "sticker" ? STICKER_DEFAULT_W_PCT : IMAGE_DEFAULT_W_PCT,
      z: Math.min(MAX_Z, Math.max(DEFAULT_Z[kind], ...pictureZ.map((z) => z + 1))),
    },
    kind,
  );
}

// "Đặt lại" of a picture: back to the middle at its default size, still on the same layer.
export function resetPlacedObject(entry: EditorObject): StageObject {
  const kind = entry.kind === "image" ? "image" : "sticker";
  return { ...defaultPlacedObject(kind, []), z: zOf(entry) };
}
