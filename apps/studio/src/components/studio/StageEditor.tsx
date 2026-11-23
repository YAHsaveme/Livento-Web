import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  type SyntheticEvent,
} from "react";
import { orderTagPlacedStyle } from "../../OrderCodeTag";
import { KeyedAvatar } from "./KeyedAvatar";
import { StageCanvas, type StageItem } from "../../studio/StageCanvas";
import {
  AVATAR_VIDEO_SIZE,
  BIG_ROTATE_STEP_DEG,
  CROP_HANDLES,
  ROTATE_STEP_DEG,
  SAFE_MARGIN_PCT,
  dragCrop,
  dragObject,
  frameSize,
  isArrowKey,
  moveObject,
  normalizeObject,
  orderTagDefaultObject,
  panFit,
  resizeFit,
  resizeObject,
  rotateObject,
  rotationKeyDirection,
  sameFit,
  sameObject,
  scaleObject,
  zoomFit,
  type BoxPct,
  type CropHandle,
  type EditorObject,
  type FrameRect,
  type Guide,
  type Point,
  type Size,
} from "../../studio/stageEditor";
import {
  ORDER_TAG_REFERENCE_W_PCT,
  cropCss,
  cropHeightRatio,
  fitCss,
  type FrameFit,
  type StageCrop,
  type StageObject,
} from "../../studio/stageLayout";
import { studioCanvasClass, type StudioCanvasFormat } from "../../studio/studioComposition";
import type { SessionAssetAttachment } from "../../types";

export type StageHost = { name: string; portrait?: string };

// What a gesture changes: a placement, or (background) a fit.
export type StageChange = { object?: StageObject; fit?: FrameFit };

// Crop mode: the whole picture is shown where it really is and the kept part is edited on it.
export type CropSession = { id: string; full: StageObject; crop: StageCrop; aspect: number };

type Mode = "move" | "resize" | "rotate" | "pan" | "zoom" | "crop" | "pinch";
type Gesture = {
  id: string;
  kind: EditorObject["kind"];
  mode: Mode;
  pointerId: number;
  frame: FrameRect;
  origin: Point;
  start: StageObject | null;
  startFit: FrameFit | null;
  startCrop?: StageCrop;
  handle?: CropHandle;
  box?: BoxPct;
  natural?: Size;
  pinchDistance?: number;
  last: StageChange | null;
};
type PlacedItem = StageItem & { entry: EditorObject };

const CORNERS = ["nw", "ne", "sw", "se"] as const;
const BIG_NUDGE = 5;

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "AI"
  );
}

function rectOf(element: Element): FrameRect {
  const rect = element.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

// The picture's natural shape once it has loaded (images and videos alike).
function naturalOf(event: SyntheticEvent<HTMLImageElement | HTMLVideoElement>): Size | null {
  const media = event.currentTarget;
  const size =
    media instanceof HTMLVideoElement
      ? { width: media.videoWidth, height: media.videoHeight }
      : { width: media.naturalWidth, height: media.naturalHeight };
  return size.width > 0 && size.height > 0 ? size : null;
}

// The live frame as the egress page draws it (same stage CSS, same StageCanvas, same fit and crop
// CSS), with every object draggable: the background pans and zooms, the avatar, the order card,
// overlays and pictures move, resize, turn and crop. Pointer Events only: the pointer is captured on
// the grabbed element, the frame follows it and reports the final change once on release.
export function StageEditor({
  canvasFormat,
  title,
  host,
  liveAvatar,
  objects,
  selectedId,
  locked,
  cropping,
  showSafeZone,
  onSelect,
  onDraft,
  onCommit,
  onAbort,
  onNudge,
  onRotate,
  onScale,
  onOrderTagDefault,
  onAspect,
  onCropDraft,
  onCropRequest,
  onCropEnd,
}: {
  canvasFormat: StudioCanvasFormat;
  title: string;
  host?: StageHost;
  // The on-air page passes the LiveKit video so the avatar is the real, keyed one, not a portrait.
  liveAvatar?: RefObject<HTMLVideoElement | null>;
  // Drafts already applied: what is shown is what is passed. Includes the background and the
  // full-frame overlays.
  objects: EditorObject[];
  selectedId: string | null;
  // A save is in flight: no new gesture until it settles.
  locked: boolean;
  cropping: CropSession | null;
  showSafeZone: boolean;
  onSelect: (id: string | null) => void;
  onDraft: (id: string, change: StageChange) => void;
  onCommit: (id: string, change: StageChange) => void;
  onAbort: (id: string) => void;
  onNudge: (id: string, key: string, step: number) => void;
  // "[" / "]": turn the selected object by a number of degrees (the rotate handle for the keyboard).
  onRotate: (id: string, deg: number) => void;
  // Ctrl/⌘ + wheel or a trackpad pinch: scale (zoom for the background), saved after a pause.
  onScale: (id: string, factor: number) => void;
  onOrderTagDefault: (object: StageObject) => void;
  onAspect: (id: string, aspect: number) => void;
  onCropDraft: (crop: StageCrop) => void;
  onCropRequest: (id: string) => void;
  onCropEnd: (apply: boolean) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const naturals = useRef(new Map<string, Size>());
  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const scaleRef = useRef(onScale);
  scaleRef.current = onScale;
  const [guides, setGuides] = useState<Guide[]>([]);
  const [dragging, setDragging] = useState(false);
  const units = frameSize(canvasFormat);

  const background = objects.find((entry) => entry.kind === "background");
  const avatar = objects.find((entry) => entry.id === "avatar");
  const card = objects.find((entry) => entry.id === "order_tag");
  const cardPlaced = Boolean(card?.placed && card.object);
  const pictures: PlacedItem[] = objects.flatMap((entry) => {
    if (entry.source.type !== "asset" || entry.kind === "background") return [];
    const object = cropping?.id === entry.id ? cropping.full : entry.object;
    return object ? [{ id: entry.id, kind: entry.kind, object, entry }] : [];
  });
  const unmeasuredOverlays = objects.filter(
    (entry) => entry.fullFrame && entry.kind === "overlay" && !entry.object,
  );
  const items: PlacedItem[] =
    avatar?.object && host !== undefined
      ? [{ id: avatar.id, kind: avatar.kind, object: avatar.object, entry: avatar }, ...pictures]
      : pictures;

  // The card's CSS band is its default placement; measure it so a first drag, resize or quick
  // action starts from exactly where it is drawn.
  useLayoutEffect(() => {
    if (cardPlaced) return;
    let alive = true;
    const measure = () => {
      const frame = frameRef.current;
      const element = cardRef.current;
      if (!alive || !frame || !element) return;
      onOrderTagDefault(
        orderTagDefaultObject(frame.getBoundingClientRect(), element.getBoundingClientRect()),
      );
    };
    measure();
    void document.fonts?.ready.then(measure);
    return () => {
      alive = false;
    };
  }, [canvasFormat, cardPlaced, onOrderTagDefault]);

  // "Cắt ảnh" is pressed in the toolbar under the frame; bring the frame back into view so the
  // picture being cut is actually visible (on a phone it is usually scrolled away).
  const croppingId = cropping?.id;
  useEffect(() => {
    if (croppingId) frameRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [croppingId]);

  // Ctrl/⌘ + wheel (also what a trackpad pinch sends) scales the selected object. React's wheel
  // listener is passive, so this one is added by hand to be allowed to stop the page zoom.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const wheel = (event: WheelEvent) => {
      const id = selectedRef.current;
      if (!(event.ctrlKey || event.metaKey) || !id || lockedRef.current) return;
      const entry = objectsRef.current.find((item) => item.id === id);
      if (!entry?.editable) return;
      event.preventDefault();
      scaleRef.current(id, Math.exp(-event.deltaY * 0.0025));
    };
    frame.addEventListener("wheel", wheel, { passive: false });
    return () => frame.removeEventListener("wheel", wheel);
  }, []);

  function remember(id: string, size: Size | null) {
    if (!size) return;
    naturals.current.set(id, size);
    onAspect(id, size.width / size.height);
  }

  function visibleBox(element: Element, frame: FrameRect): BoxPct {
    const rect = element.getBoundingClientRect();
    return { w: (rect.width / frame.width) * 100, h: (rect.height / frame.height) * 100 };
  }

  function begin(event: PointerEvent<HTMLElement>, id: string, mode: Mode, handle?: CropHandle) {
    const entry = objectsRef.current.find((item) => item.id === id);
    const frame = frameRef.current;
    if (!entry?.editable || !frame || locked || event.button !== 0) return;
    if (gesture.current?.mode === "pinch") return;
    if (cropping && (mode !== "crop" || cropping.id !== id)) return;
    const isFit = entry.kind === "background";
    if (!isFit && !entry.object) return;
    event.stopPropagation();
    onSelect(id);
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = rectOf(frame);
    const hit = event.currentTarget.closest("[data-stage-object]") ?? event.currentTarget;
    gesture.current = {
      id,
      kind: entry.kind,
      mode: isFit && mode === "move" ? "pan" : isFit && mode === "resize" ? "zoom" : mode,
      pointerId: event.pointerId,
      frame: rect,
      origin: { x: event.clientX, y: event.clientY },
      start: entry.object ? normalizeObject(entry.object, entry.kind) : null,
      startFit: entry.fit ?? null,
      startCrop: cropping?.crop,
      handle,
      // Pictures snap to the guides; the avatar and the order card keep the centre line only.
      box: mode === "move" && entry.source.type === "asset" ? visibleBox(hit, rect) : undefined,
      natural: naturals.current.get(id),
      last: null,
    };
    if (mode === "move" || isFit) setDragging(true);
  }

  // Two fingers on the frame while something is selected: pinch to resize (zoom the background).
  function beginPinch() {
    const id = selectedRef.current;
    const entry = objectsRef.current.find((item) => item.id === id);
    const frame = frameRef.current;
    if (!id || !entry?.editable || !frame || locked || cropping) return;
    const [a, b] = [...pointers.current.values()];
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    if (distance < 8) return;
    const active = gesture.current;
    if (active && active.id !== id) onAbort(active.id);
    gesture.current = {
      id,
      kind: entry.kind,
      mode: "pinch",
      pointerId: -1,
      frame: rectOf(frame),
      origin: a,
      start: entry.object ? normalizeObject(entry.object, entry.kind) : null,
      startFit: entry.fit ?? null,
      pinchDistance: distance,
      last: null,
    };
    setGuides([]);
  }

  function track(event: PointerEvent<HTMLElement>) {
    if (pointers.current.has(event.pointerId)) {
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    const active = gesture.current;
    if (!active) return;
    if (active.mode === "pinch") {
      const [a, b] = [...pointers.current.values()];
      if (!a || !b || !active.pinchDistance) return;
      const factor = Math.hypot(a.x - b.x, a.y - b.y) / active.pinchDistance;
      active.last = active.startFit
        ? { fit: zoomFit(active.startFit, factor) }
        : active.start
          ? { object: scaleObject(active.start, factor, active.kind) }
          : null;
      if (active.last) onDraft(active.id, active.last);
      return;
    }
    if (event.pointerId !== active.pointerId) return;
    const to = { x: event.clientX, y: event.clientY };
    if (active.mode === "crop" && active.startCrop && active.handle && cropping) {
      const fullWidth = (cropping.full.w_pct / 100) * active.frame.width;
      const crop = dragCrop(
        active.startCrop,
        active.handle,
        { x: to.x - active.origin.x, y: to.y - active.origin.y },
        cropping.full.rotation_deg ?? 0,
        { width: fullWidth, height: fullWidth / cropping.aspect },
      );
      onCropDraft(crop);
      return;
    }
    if (active.startFit) {
      const fit =
        active.mode === "zoom"
          ? resizeFit(active.startFit, active.frame, active.origin, to)
          : active.natural
            ? panFit(active.startFit, active.frame, active.natural, active.origin, to)
            : active.startFit;
      active.last = { fit };
      onDraft(active.id, active.last);
      return;
    }
    if (!active.start) return;
    if (active.mode === "move" && active.box) {
      const moved = dragObject(
        active.start,
        active.frame,
        active.origin,
        to,
        active.kind,
        active.box,
        !event.altKey,
      );
      setGuides(moved.guides);
      active.last = { object: moved.object };
    } else if (active.mode === "move") {
      active.last = {
        object: moveObject(active.start, active.frame, active.origin, to, active.kind),
      };
    } else {
      const solve = active.mode === "resize" ? resizeObject : rotateObject;
      active.last = { object: solve(active.start, active.frame, active.origin, to, active.kind) };
    }
    onDraft(active.id, active.last);
  }

  function release(event: PointerEvent<HTMLElement>, accept: boolean) {
    pointers.current.delete(event.pointerId);
    const active = gesture.current;
    if (!active) return;
    if (active.mode !== "pinch" && event.pointerId !== active.pointerId) return;
    gesture.current = null;
    setGuides([]);
    setDragging(false);
    if (active.mode === "crop") return;
    const changed =
      active.last?.fit && active.startFit
        ? !sameFit(active.last.fit, active.startFit)
        : Boolean(
            active.last?.object && active.start && !sameObject(active.last.object, active.start),
          );
    if (accept && active.last && changed) onCommit(active.id, active.last);
    else onAbort(active.id);
  }

  function keyDown(event: KeyboardEvent<HTMLElement>, entry: EditorObject) {
    if (!entry.editable) return;
    if (cropping) {
      if (event.key === "Enter") {
        event.preventDefault();
        onCropEnd(true);
      } else if (event.key === "Escape") {
        event.preventDefault();
        onCropEnd(false);
      }
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(entry.id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onSelect(null);
    } else if (isArrowKey(event.key)) {
      event.preventDefault();
      onNudge(entry.id, event.key, event.shiftKey ? BIG_NUDGE : 1);
    } else if (rotationKeyDirection(event.key) !== 0) {
      event.preventDefault();
      const step =
        event.shiftKey || event.key === "{" || event.key === "}"
          ? BIG_ROTATE_STEP_DEG
          : ROTATE_STEP_DEG;
      onRotate(entry.id, rotationKeyDirection(event.key) * step);
    } else if (event.key === "+" || event.key === "=" || event.key === "-") {
      event.preventDefault();
      onScale(entry.id, event.key === "-" ? 1 / 1.1 : 1.1);
    }
  }

  function interactive(entry: EditorObject) {
    const selected = entry.id === selectedId;
    return {
      role: "button" as const,
      tabIndex: entry.editable ? 0 : -1,
      "aria-label": `${entry.label}${entry.editable ? "" : " (đã khóa)"}`,
      "aria-pressed": selected,
      "aria-disabled": !entry.editable,
      "data-stage-object": entry.id,
      "data-selected": selected || undefined,
      onPointerDown: (event: PointerEvent<HTMLElement>) => begin(event, entry.id, "move"),
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => keyDown(event, entry),
      onFocus: () => entry.editable && !cropping && onSelect(entry.id),
      onDoubleClick: () =>
        entry.editable && entry.source.type === "asset" && entry.kind !== "background"
          ? onCropRequest(entry.id)
          : undefined,
    };
  }

  function chrome(entry: EditorObject) {
    if (entry.id !== selectedId || !entry.editable || cropping) return null;
    return (
      <span className="stage-chrome" aria-hidden="true">
        {CORNERS.map((corner) => (
          <span
            key={corner}
            className={`stage-handle is-${corner}`}
            data-handle="resize"
            onPointerDown={(event) => begin(event, entry.id, "resize")}
          />
        ))}
        {entry.kind !== "background" && (
          <span
            className="stage-handle is-rotate"
            data-handle="rotate"
            onPointerDown={(event) => begin(event, entry.id, "rotate")}
          />
        )}
      </span>
    );
  }

  function cropBox(entry: EditorObject) {
    if (cropping?.id !== entry.id) return null;
    const { left_pct: l, top_pct: t, right_pct: r, bottom_pct: b } = cropping.crop;
    return (
      <span
        className="stage-crop-box"
        data-crop-box=""
        style={{ left: `${l}%`, top: `${t}%`, right: `${r}%`, bottom: `${b}%` }}
      >
        {CROP_HANDLES.map((handle) => (
          <span
            key={handle}
            className={`stage-crop-handle is-${handle}`}
            data-crop-handle={handle}
            onPointerDown={(event) => begin(event, entry.id, "crop", handle)}
          />
        ))}
      </span>
    );
  }

  const cardStyle: CSSProperties | undefined =
    cardPlaced && card?.object
      ? ({
          ...orderTagPlacedStyle(card.object),
          "--stage-inv": ORDER_TAG_REFERENCE_W_PCT / card.object.w_pct,
        } as CSSProperties)
      : undefined;
  const backgroundArtifact =
    background?.source.type === "asset" ? background.source.attachment.artifact : undefined;
  const backgroundStyle = background?.fit ? fitCss(background.fit) : undefined;

  return (
    <div className="stage-editor-viewport">
      <div
        ref={frameRef}
        className={`livento-output-stage stage-editor-frame ${studioCanvasClass(canvasFormat)} is-chroma${cropping ? " is-cropping" : ""}`}
        data-stage-editor=""
        data-canvas={canvasFormat}
        style={{ "--stage-units": `${units.width} / ${units.height}` } as CSSProperties}
        onPointerDownCapture={(event) => {
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          if (pointers.current.size === 2) beginPinch();
        }}
        onPointerDown={(event) => {
          if ((event.target as Element).closest("[data-stage-object]")) return;
          if (!cropping) onSelect(null);
        }}
        onPointerMove={track}
        onPointerUp={(event) => release(event, true)}
        onPointerCancel={(event) => release(event, false)}
      >
        {backgroundArtifact?.url && backgroundArtifact.type === "video" ? (
          <video
            className="livento-output-background"
            src={backgroundArtifact.url}
            style={backgroundStyle}
            muted
            autoPlay
            loop
            playsInline
            onLoadedMetadata={(event) => background && remember(background.id, naturalOf(event))}
          />
        ) : backgroundArtifact?.url ? (
          <img
            className="livento-output-background"
            src={backgroundArtifact.url}
            style={backgroundStyle}
            alt=""
            draggable={false}
            onLoad={(event) => background && remember(background.id, naturalOf(event))}
          />
        ) : (
          <div className="livento-output-background livento-output-brand-background" />
        )}
        <div className="livento-output-light" />
        {background && (
          <div
            className={`stage-editor-interactive stage-editor-backdrop${background.editable ? "" : " is-locked"}`}
            {...interactive(background)}
          >
            {chrome(background)}
          </div>
        )}
        {unmeasuredOverlays.map((entry) => {
          const artifact =
            entry.source.type === "asset" ? entry.source.attachment.artifact : undefined;
          const fit =
            entry.source.type === "asset"
              ? entry.source.attachment.playback_config?.fit
              : undefined;
          return artifact?.url ? (
            <img
              key={entry.id}
              className="livento-output-overlay"
              src={artifact.url}
              style={fit ? fitCss(fit) : undefined}
              alt=""
              draggable={false}
              onLoad={(event) => remember(entry.id, naturalOf(event))}
            />
          ) : null;
        })}
        <StageCanvas
          items={items}
          renderItem={({ entry, object }) => {
            const ratio = cropping?.id === entry.id ? 1 : cropHeightRatio(object.crop);
            const hitStyle: CSSProperties | undefined =
              ratio === 1
                ? undefined
                : { top: `${((1 - ratio) / 2) * 100}%`, bottom: `${((1 - ratio) / 2) * 100}%` };
            const artifact =
              entry.source.type === "asset" ? entry.source.attachment.artifact : undefined;
            return (
              <>
                {entry.id === "avatar" ? (
                  <div
                    className="stage-editor-avatar"
                    style={{
                      aspectRatio: `${AVATAR_VIDEO_SIZE.width} / ${AVATAR_VIDEO_SIZE.height}`,
                    }}
                  >
                    {liveAvatar && <KeyedAvatar videoRef={liveAvatar} />}
                    {host?.portrait ? (
                      <img src={host.portrait} alt="" draggable={false} />
                    ) : (
                      <span aria-hidden="true">{initials(host?.name ?? "")}</span>
                    )}
                  </div>
                ) : artifact?.url && artifact.type === "video" ? (
                  <video
                    className="livento-output-placed-media"
                    src={artifact.url}
                    style={
                      object.crop && cropping?.id !== entry.id ? cropCss(object.crop) : undefined
                    }
                    muted
                    autoPlay
                    loop
                    playsInline
                    onLoadedMetadata={(event) => remember(entry.id, naturalOf(event))}
                  />
                ) : artifact?.url ? (
                  <img
                    className="livento-output-placed-media"
                    src={artifact.url}
                    style={
                      object.crop && cropping?.id !== entry.id ? cropCss(object.crop) : undefined
                    }
                    alt=""
                    draggable={false}
                    onLoad={(event) => remember(entry.id, naturalOf(event))}
                  />
                ) : null}
                <div
                  className={`stage-editor-interactive stage-editor-hit${entry.editable ? "" : " is-locked"}`}
                  style={hitStyle}
                  {...interactive(entry)}
                >
                  {chrome(entry)}
                  {cropBox(entry)}
                </div>
              </>
            );
          }}
        />
        <div className="livento-output-title">
          <span>LIVENTO · Người dẫn AI</span>
          <strong>{title || "AI Livestream"}</strong>
        </div>
        <div className="livento-output-live">
          <i /> LIVE
        </div>
        {card && (
          <div
            ref={cardRef}
            className={`livento-order-tag is-shown stage-editor-interactive${cardPlaced ? " is-placed" : ""}${card.editable ? "" : " is-locked"}`}
            style={cardStyle}
            {...interactive(card)}
          >
            <span className="livento-order-tag-kicker">CHỐT ĐƠN</span>
            <strong className="livento-order-tag-code">A12</strong>
            <span className="livento-order-tag-hint">Bình luận: Chốt A12 + số lượng</span>
            {chrome(card)}
          </div>
        )}
        {(showSafeZone || dragging) && (
          <div
            className="stage-safe-zone"
            aria-hidden="true"
            style={{ inset: `${SAFE_MARGIN_PCT}%` }}
            data-safe-zone=""
          />
        )}
        {guides.map((guide) => (
          <div
            key={`${guide.axis}-${guide.at}`}
            className={`stage-guide is-${guide.axis}`}
            style={guide.axis === "x" ? { left: `${guide.at}%` } : { top: `${guide.at}%` }}
            data-guide={`${guide.axis}:${guide.at}`}
            aria-hidden="true"
          />
        ))}
      </div>
    </div>
  );
}
