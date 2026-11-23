// Pure model of the Studio stage editor: pointer geometry, quick actions, and how saved layouts map
// onto draggable objects. Units are % of the live frame, the same as studio/stageLayout.ts.
import { DEFAULT_AVATAR_PLACEMENT, placementRect } from "../chromaKey.ts";
import type { SessionAssetAttachment } from "../types.ts";
import {
  CROP_EDGE_MAX_PCT,
  DEFAULT_FIT,
  DEFAULT_Z,
  FIT_ZOOM_MAX,
  FIT_ZOOM_MIN,
  ORDER_TAG_REFERENCE_W_PCT,
  parseFrameFit,
  parseOverlayKind,
  parseStageCrop,
  parseStageObject,
  stageZ,
  type FrameFit,
  type FrameFitMode,
  type StageCrop,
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
  const normalized: StageObject = {
    x_pct: round2(parsed.x_pct),
    y_pct: round2(parsed.y_pct),
    w_pct: round2(parsed.w_pct),
    rotation_deg: round2(parsed.rotation_deg ?? 0),
    z: stageZ(parsed, kind),
  };
  if (parsed.crop) normalized.crop = roundCrop(parsed.crop);
  return normalized;
}

function roundCrop(crop: StageCrop): StageCrop {
  return {
    left_pct: round2(crop.left_pct),
    top_pct: round2(crop.top_pct),
    right_pct: round2(crop.right_pct),
    bottom_pct: round2(crop.bottom_pct),
  };
}

export function sameCrop(a: StageCrop | undefined, b: StageCrop | undefined) {
  if (!a || !b) return !a && !b;
  return (
    a.left_pct === b.left_pct &&
    a.top_pct === b.top_pct &&
    a.right_pct === b.right_pct &&
    a.bottom_pct === b.bottom_pct
  );
}

export function sameObject(a: StageObject, b: StageObject) {
  return (
    a.x_pct === b.x_pct &&
    a.y_pct === b.y_pct &&
    a.w_pct === b.w_pct &&
    (a.rotation_deg ?? 0) === (b.rotation_deg ?? 0) &&
    a.z === b.z &&
    sameCrop(a.crop, b.crop)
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

// Keyboard rotation: "]" turns clockwise and "[" counter-clockwise, so the rotate handle (which
// only a pointer can drag) has a keyboard equivalent. No snapping: a one-degree press must show.
// With Shift the same keys type "}" and "{", which turn by the larger step.
export const ROTATE_STEP_DEG = 5;
export const BIG_ROTATE_STEP_DEG = 15;

export function rotationKeyDirection(key: string): -1 | 0 | 1 {
  return key === "]" || key === "}" ? 1 : key === "[" || key === "{" ? -1 : 0;
}

export function rotateObjectBy(
  object: StageObject,
  deg: number,
  kind: StageObjectKind,
): StageObject {
  return normalizeObject(
    { ...object, rotation_deg: normalizeAngle((object.rotation_deg ?? 0) + deg) },
    kind,
  );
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

export function nudgeObject(
  object: StageObject,
  key: string,
  kind: StageObjectKind,
  step = NUDGE_PCT,
): StageObject {
  const direction = ARROWS[key];
  if (!direction) return object;
  return normalizeObject(
    {
      ...object,
      x_pct: object.x_pct + direction.x * step,
      y_pct: object.y_pct + direction.y * step,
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
  // Full-frame pictures (the background; an overlay not yet moved). The background is framed by
  // fit; such an overlay has the placement that draws like it (once its shape is known), so the
  // first drag turns it into a placed object without a jump.
  fullFrame?: boolean;
  fit?: FrameFit;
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

// The background and the overlays drawn over the whole frame. aspects holds each picture's
// width / height once it has loaded (keyed by attachment id).
export function buildFrameObjects(input: {
  background?: SessionAssetAttachment;
  assets: readonly SessionAssetAttachment[];
  canvasFormat: StudioCanvasFormat;
  aspects: Readonly<Record<string, number>>;
  editable: boolean;
}): EditorObject[] {
  const objects: EditorObject[] = [];
  if (input.background?.artifact?.url) {
    const saved = parseFrameFit(input.background.playback_config?.fit);
    objects.push({
      id: input.background.id,
      kind: "background",
      label: "Ảnh nền",
      object: null,
      fit: saved ?? DEFAULT_FIT.background,
      fullFrame: true,
      placed: Boolean(saved),
      editable: input.editable && input.background.artifact.type !== "audio",
      removable: false,
      source: { type: "asset", attachment: input.background },
    });
  }
  const frame = frameSize(input.canvasFormat);
  flatOverlayAssets(input.assets).forEach((attachment, index, list) => {
    // An overlay framed through the API (zoomed or panned) is drawn by its fit; picking it up would
    // jump, so it is shown but not dragged.
    const fit = parseFrameFit(attachment.playback_config?.fit);
    const plain = !fit || sameFit(normalizeFit(fit), DEFAULT_FIT.overlay);
    const aspect = plain ? input.aspects[attachment.id] : undefined;
    objects.push({
      id: attachment.id,
      kind: "overlay",
      label: list.length > 1 ? `Lớp phủ ${index + 1}` : "Lớp phủ",
      object: aspect ? containObject(frame, aspect) : null,
      fullFrame: true,
      placed: false,
      editable: input.editable && Boolean(aspect),
      removable: false,
      source: { type: "asset", attachment },
    });
  });
  return objects;
}

export function zOf(entry: Pick<EditorObject, "object" | "kind">) {
  return stageZ(entry.object ?? undefined, entry.kind);
}

// The background is always at the bottom and never takes part in "Lên/Xuống lớp".
export function otherZs(objects: readonly EditorObject[], id: string) {
  return objects.filter((entry) => entry.id !== id && entry.kind !== "background").map(zOf);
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

// Guides ----------------------------------------------------------------------------------------

// The margin kept clear of the frame edge (a common title-safe margin; not tied to any platform).
export const SAFE_MARGIN_PCT = 5;
export const SNAP_GUIDE_PCT = 1.5;

export type Guide = { axis: "x" | "y"; at: number };
// The visible box of an object while it is dragged, in % of the frame.
export type BoxPct = { w: number; h: number };

// Lines an edge or the centre is pulled to: the frame's middle, its safe margin and its edges.
function snapAxis(center: number, half: number, threshold: number) {
  const candidates = [
    { at: 50, offset: 0 },
    { at: SAFE_MARGIN_PCT, offset: half },
    { at: 100 - SAFE_MARGIN_PCT, offset: -half },
    { at: 0, offset: half },
    { at: 100, offset: -half },
  ];
  let best: { center: number; at: number; distance: number } | null = null;
  for (const candidate of candidates) {
    const target = candidate.at + candidate.offset;
    const distance = Math.abs(center - target);
    if (distance <= threshold && (!best || distance < best.distance)) {
      best = { center: target, at: candidate.at, distance };
    }
  }
  return best;
}

// Snaps a dragged object to the guides and says which lines it touches. A turned object only snaps
// its centre: its edges are no longer the box's edges.
export function snapToGuides(
  object: StageObject,
  box: BoxPct,
  threshold = SNAP_GUIDE_PCT,
): { object: StageObject; guides: Guide[] } {
  const straight = Math.abs(normalizeAngle(object.rotation_deg ?? 0)) % 90 === 0;
  const halfW = straight ? box.w / 2 : 0;
  const halfH = straight ? box.h / 2 : 0;
  const x = snapAxis(object.x_pct, halfW, threshold);
  const y = snapAxis(object.y_pct, halfH, threshold);
  const guides: Guide[] = [];
  if (x) guides.push({ axis: "x", at: x.at });
  if (y) guides.push({ axis: "y", at: y.at });
  return {
    object: {
      ...object,
      x_pct: x ? round2(x.center) : object.x_pct,
      y_pct: y ? round2(y.center) : object.y_pct,
    },
    guides,
  };
}

// A move with the guides; with snapping off (Alt held) it follows the pointer exactly.
export function dragObject(
  start: StageObject,
  frame: FrameRect,
  from: Point,
  to: Point,
  kind: StageObjectKind,
  box: BoxPct,
  snap: boolean,
): { object: StageObject; guides: Guide[] } {
  if (frame.width <= 0 || frame.height <= 0) return { object: start, guides: [] };
  const moved = {
    ...start,
    x_pct: start.x_pct + ((to.x - from.x) / frame.width) * 100,
    y_pct: start.y_pct + ((to.y - from.y) / frame.height) * 100,
  };
  const snapped = snap ? snapToGuides(moved, box) : { object: moved, guides: [] };
  return { object: normalizeObject(snapped.object, kind), guides: snapped.guides };
}

// Full-frame fit (background) -------------------------------------------------------------------

export type Size = { width: number; height: number };
export const FIT_ZOOM_STEP = 1.25;

export function normalizeFit(fit: FrameFit): FrameFit {
  const parsed = parseFrameFit(fit) ?? DEFAULT_FIT.background;
  return {
    mode: parsed.mode,
    zoom: round2(parsed.zoom),
    focus_x_pct: round2(parsed.focus_x_pct),
    focus_y_pct: round2(parsed.focus_y_pct),
  };
}

export function sameFit(a: FrameFit, b: FrameFit) {
  return (
    a.mode === b.mode &&
    a.zoom === b.zoom &&
    a.focus_x_pct === b.focus_x_pct &&
    a.focus_y_pct === b.focus_y_pct
  );
}

// The picture's drawn size before the zoom, as object-fit lays it out.
export function fittedSize(natural: Size, frame: Size, mode: FrameFitMode): Size {
  if (natural.width <= 0 || natural.height <= 0) return frame;
  const scales = [frame.width / natural.width, frame.height / natural.height];
  const scale = mode === "cover" ? Math.max(...scales) : Math.min(...scales);
  return { width: natural.width * scale, height: natural.height * scale };
}

// Dragging the picture keeps the point under the finger under the finger. With the CSS of fitCss a
// picture point u sits at x = W*fx + zoom*drawn*(u - fx), so a pointer step dx needs
// dfx = dx / (W - zoom*drawn). When the picture exactly spans an axis there is nothing to pan.
export function panFit(
  start: FrameFit,
  frame: FrameRect,
  natural: Size,
  from: Point,
  to: Point,
): FrameFit {
  const drawn = fittedSize(natural, frame, start.mode);
  const axis = (focus: number, delta: number, span: number, picture: number) => {
    const room = span - start.zoom * picture;
    if (Math.abs(room) < 1) return focus;
    return Math.min(100, Math.max(0, focus + (delta / room) * 100));
  };
  return normalizeFit({
    ...start,
    focus_x_pct: axis(start.focus_x_pct, to.x - from.x, frame.width, drawn.width),
    focus_y_pct: axis(start.focus_y_pct, to.y - from.y, frame.height, drawn.height),
  });
}

export function zoomFit(start: FrameFit, factor: number): FrameFit {
  return normalizeFit({
    ...start,
    zoom: Math.min(FIT_ZOOM_MAX, Math.max(FIT_ZOOM_MIN, start.zoom * factor)),
  });
}

// A frame-corner handle zooms by how much farther the pointer is from the focus point.
export function resizeFit(start: FrameFit, frame: FrameRect, from: Point, to: Point): FrameFit {
  const focus = {
    x: frame.left + (frame.width * start.focus_x_pct) / 100,
    y: frame.top + (frame.height * start.focus_y_pct) / 100,
  };
  const before = Math.hypot(from.x - focus.x, from.y - focus.y);
  if (before < 1) return start;
  return zoomFit(start, Math.hypot(to.x - focus.x, to.y - focus.y) / before);
}

export type FitAction = "cover" | "contain" | "center" | "zoom_in" | "zoom_out";

export function applyFitAction(action: FitAction, fit: FrameFit): FrameFit {
  switch (action) {
    case "cover":
    case "contain":
      return normalizeFit({ ...fit, mode: action });
    case "center":
      return normalizeFit({ ...fit, focus_x_pct: 50, focus_y_pct: 50 });
    case "zoom_in":
      return zoomFit(fit, FIT_ZOOM_STEP);
    case "zoom_out":
      return zoomFit(fit, 1 / FIT_ZOOM_STEP);
  }
}

// Arrow keys move the background with the arrow: the focus moves the other way, 1% of the picture.
export function nudgeFit(fit: FrameFit, key: string, step = NUDGE_PCT): FrameFit {
  const direction = ARROWS[key];
  if (!direction) return fit;
  const clampPct = (value: number) => Math.min(100, Math.max(0, value));
  return normalizeFit({
    ...fit,
    focus_x_pct: clampPct(fit.focus_x_pct - direction.x * step),
    focus_y_pct: clampPct(fit.focus_y_pct - direction.y * step),
  });
}

// Crop ------------------------------------------------------------------------------------------

export type CropHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
export const CROP_HANDLES: readonly CropHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
export const NO_CROP: StageCrop = { left_pct: 0, top_pct: 0, right_pct: 0, bottom_pct: 0 };

function rotatePoint(point: Point, deg: number): Point {
  const rad = (deg * Math.PI) / 180;
  return {
    x: point.x * Math.cos(rad) - point.y * Math.sin(rad),
    y: point.x * Math.sin(rad) + point.y * Math.cos(rad),
  };
}

function withoutCrop(object: StageObject): StageObject {
  const copy = { ...object };
  delete copy.crop;
  return copy;
}

// The whole, uncropped picture with the visible part left where it is: what crop mode shows. In
// frame units (frameSize), where one unit is the same length on both axes; aspect is the source
// picture's width / height.
export function uncroppedObject(object: StageObject, frame: Size, aspect: number): StageObject {
  const crop = object.crop ?? NO_CROP;
  const l = crop.left_pct / 100;
  const t = crop.top_pct / 100;
  const r = crop.right_pct / 100;
  const b = crop.bottom_pct / 100;
  const full = ((object.w_pct / 100) * frame.width) / (1 - l - r);
  const fullHeight = full / aspect;
  const offset = rotatePoint(
    { x: (full * (l - r)) / 2, y: (fullHeight * (t - b)) / 2 },
    object.rotation_deg ?? 0,
  );
  return {
    ...withoutCrop(object),
    x_pct: (((object.x_pct / 100) * frame.width - offset.x) / frame.width) * 100,
    y_pct: (((object.y_pct / 100) * frame.height - offset.y) / frame.height) * 100,
    w_pct: (full / frame.width) * 100,
  };
}

// The inverse: the placement of what remains when `full` is cut by `crop`.
export function croppedObject(
  full: StageObject,
  crop: StageCrop,
  frame: Size,
  aspect: number,
  kind: StageObjectKind,
): StageObject {
  const l = crop.left_pct / 100;
  const t = crop.top_pct / 100;
  const r = crop.right_pct / 100;
  const b = crop.bottom_pct / 100;
  const fullWidth = (full.w_pct / 100) * frame.width;
  const fullHeight = fullWidth / aspect;
  const offset = rotatePoint(
    { x: (fullWidth * (l - r)) / 2, y: (fullHeight * (t - b)) / 2 },
    full.rotation_deg ?? 0,
  );
  const object: StageObject = {
    ...withoutCrop(full),
    x_pct: (((full.x_pct / 100) * frame.width + offset.x) / frame.width) * 100,
    y_pct: (((full.y_pct / 100) * frame.height + offset.y) / frame.height) * 100,
    w_pct: (fullWidth * (1 - l - r) * 100) / frame.width,
  };
  const kept = parseStageCrop(crop);
  if (kept) object.crop = kept;
  return normalizeObject(object, kind);
}

// Moves the dragged edges by the pointer step, measured along the picture's own (turned) axes.
export function dragCrop(
  start: StageCrop,
  handle: CropHandle,
  delta: Point,
  rotationDeg: number,
  fullPx: Size,
): StageCrop {
  if (fullPx.width <= 0 || fullPx.height <= 0) return start;
  const local = rotatePoint(delta, -rotationDeg);
  const dx = (local.x / fullPx.width) * 100;
  const dy = (local.y / fullPx.height) * 100;
  const next = { ...start };
  const limit = (value: number, other: number) =>
    Math.min(CROP_EDGE_MAX_PCT - other, Math.max(0, value));
  if (handle.includes("w")) next.left_pct = limit(start.left_pct + dx, start.right_pct);
  if (handle.includes("e")) next.right_pct = limit(start.right_pct - dx, start.left_pct);
  if (handle.includes("n")) next.top_pct = limit(start.top_pct + dy, start.bottom_pct);
  if (handle.includes("s")) next.bottom_pct = limit(start.bottom_pct - dy, start.top_pct);
  return roundCrop(next);
}

// Presets for pictures ---------------------------------------------------------------------------

export type PicturePreset = "fit_frame" | "bottom_band" | "logo_left" | "logo_right";
// A logo takes this share of the frame's shorter side.
export const LOGO_SIZE_RATIO = 0.22;

// Width / height of what is visible: the source shape cut by the crop.
export function visibleAspect(aspect: number, crop: StageCrop | undefined) {
  if (!crop) return aspect;
  return (aspect * (100 - crop.left_pct - crop.right_pct)) / (100 - crop.top_pct - crop.bottom_pct);
}

// One-tap placements computed from the picture's real shape, so nobody has to guess numbers.
export function presetObject(
  preset: PicturePreset,
  start: StageObject,
  frame: Size,
  aspect: number,
  kind: StageObjectKind,
): StageObject {
  const shape = visibleAspect(aspect, start.crop);
  const place = (width: number, cx: number, cy: number) =>
    normalizeObject(
      {
        ...start,
        rotation_deg: 0,
        w_pct: (width / frame.width) * 100,
        x_pct: (cx / frame.width) * 100,
        y_pct: (cy / frame.height) * 100,
      },
      kind,
    );
  const fitWidth = Math.min(frame.width, frame.height * shape);
  if (preset === "fit_frame") return place(fitWidth, frame.width / 2, frame.height / 2);
  if (preset === "bottom_band") {
    const height = frame.width / shape;
    if (height > frame.height) return place(fitWidth, frame.width / 2, frame.height / 2);
    return place(frame.width, frame.width / 2, frame.height - height / 2);
  }
  const side = LOGO_SIZE_RATIO * Math.min(frame.width, frame.height);
  const width = shape >= 1 ? side : side * shape;
  const height = width / shape;
  const marginX = (SAFE_MARGIN_PCT / 100) * frame.width;
  const marginY = (SAFE_MARGIN_PCT / 100) * frame.height;
  const cx = preset === "logo_left" ? marginX + width / 2 : frame.width - marginX - width / 2;
  return place(width, cx, marginY + height / 2);
}

// The placement that draws exactly like a full-frame overlay (object-fit: contain, centred), so an
// overlay can be picked up and moved without jumping.
export function containObject(frame: Size, aspect: number): StageObject {
  const width = Math.min(frame.width, frame.height * aspect);
  return normalizeObject({ x_pct: 50, y_pct: 50, w_pct: (width / frame.width) * 100 }, "overlay");
}
