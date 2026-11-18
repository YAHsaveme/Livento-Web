import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import { orderTagPlacedStyle } from "../../OrderCodeTag";
import { KeyedAvatar } from "./KeyedAvatar";
import { StageCanvas, type StageItem } from "../../studio/StageCanvas";
import {
  AVATAR_VIDEO_SIZE,
  isArrowKey,
  moveObject,
  normalizeObject,
  orderTagDefaultObject,
  resizeObject,
  rotateObject,
  sameObject,
  type EditorObject,
  type FrameRect,
  type Point,
} from "../../studio/stageEditor";
import { ORDER_TAG_REFERENCE_W_PCT, type StageObject } from "../../studio/stageLayout";
import { studioCanvasClass, type StudioCanvasFormat } from "../../studio/studioComposition";
import type { SessionAssetAttachment } from "../../types";

export type StageHost = { name: string; portrait?: string };

type Mode = "move" | "resize" | "rotate";
type Gesture = {
  id: string;
  kind: EditorObject["kind"];
  mode: Mode;
  pointerId: number;
  frame: FrameRect;
  origin: Point;
  start: StageObject;
  last: StageObject | null;
};
type PlacedItem = StageItem & { entry: EditorObject };

const CORNERS = ["nw", "ne", "sw", "se"] as const;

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

// The live frame as the egress page draws it (same stage CSS, same StageCanvas), with the avatar,
// the order card and the placed pictures draggable. Pointer Events only: the pointer is captured on
// the grabbed element, the frame follows it and reports the final placement once on release.
export function StageEditor({
  canvasFormat,
  title,
  host,
  liveAvatar,
  background,
  flatOverlays,
  objects,
  selectedId,
  locked,
  onSelect,
  onDraft,
  onCommit,
  onAbort,
  onNudge,
  onOrderTagDefault,
}: {
  canvasFormat: StudioCanvasFormat;
  title: string;
  host?: StageHost;
  // The on-air page passes the LiveKit video so the avatar is the real, keyed one, not a portrait.
  liveAvatar?: RefObject<HTMLVideoElement | null>;
  background?: SessionAssetAttachment;
  flatOverlays: SessionAssetAttachment[];
  // Drafts already applied: what is shown is what is passed.
  objects: EditorObject[];
  selectedId: string | null;
  // A save is in flight: no new gesture until it settles.
  locked: boolean;
  onSelect: (id: string | null) => void;
  onDraft: (id: string, object: StageObject) => void;
  onCommit: (id: string, object: StageObject) => void;
  onAbort: (id: string) => void;
  onNudge: (id: string, key: string) => void;
  onOrderTagDefault: (object: StageObject) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const objectsRef = useRef(objects);
  objectsRef.current = objects;

  const avatar = objects.find((entry) => entry.id === "avatar");
  const card = objects.find((entry) => entry.id === "order_tag");
  const cardPlaced = Boolean(card?.placed && card.object);
  const pictures: PlacedItem[] = objects.flatMap((entry) =>
    entry.source.type === "asset" && entry.object
      ? [{ id: entry.id, kind: entry.kind, object: entry.object, entry }]
      : [],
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

  function begin(event: PointerEvent<HTMLElement>, id: string, mode: Mode) {
    const entry = objectsRef.current.find((item) => item.id === id);
    const frame = frameRef.current;
    if (!entry?.editable || !entry.object || !frame || locked || event.button !== 0) return;
    event.stopPropagation();
    onSelect(id);
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = frame.getBoundingClientRect();
    gesture.current = {
      id,
      kind: entry.kind,
      mode,
      pointerId: event.pointerId,
      frame: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      origin: { x: event.clientX, y: event.clientY },
      start: normalizeObject(entry.object, entry.kind),
      last: null,
    };
  }

  function track(event: PointerEvent<HTMLElement>) {
    const active = gesture.current;
    if (!active || event.pointerId !== active.pointerId) return;
    const to = { x: event.clientX, y: event.clientY };
    const solve =
      active.mode === "move" ? moveObject : active.mode === "resize" ? resizeObject : rotateObject;
    active.last = solve(active.start, active.frame, active.origin, to, active.kind);
    onDraft(active.id, active.last);
  }

  function release(event: PointerEvent<HTMLElement>, accept: boolean) {
    const active = gesture.current;
    if (!active || event.pointerId !== active.pointerId) return;
    gesture.current = null;
    if (accept && active.last && !sameObject(active.last, active.start)) {
      onCommit(active.id, active.last);
    } else onAbort(active.id);
  }

  function keyDown(event: KeyboardEvent<HTMLElement>, entry: EditorObject) {
    if (!entry.editable) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(entry.id);
    } else if (isArrowKey(event.key)) {
      event.preventDefault();
      onNudge(entry.id, event.key);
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
      onFocus: () => entry.editable && onSelect(entry.id),
    };
  }

  function chrome(entry: EditorObject) {
    if (entry.id !== selectedId || !entry.editable) return null;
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
        <span
          className="stage-handle is-rotate"
          data-handle="rotate"
          onPointerDown={(event) => begin(event, entry.id, "rotate")}
        />
      </span>
    );
  }

  const backgroundArtifact = background?.artifact;
  const cardStyle: CSSProperties | undefined =
    cardPlaced && card?.object
      ? ({
          ...orderTagPlacedStyle(card.object),
          "--stage-inv": ORDER_TAG_REFERENCE_W_PCT / card.object.w_pct,
        } as CSSProperties)
      : undefined;

  return (
    <div className="stage-editor-viewport">
      <div
        ref={frameRef}
        className={`livento-output-stage stage-editor-frame ${studioCanvasClass(canvasFormat)} is-chroma`}
        data-stage-editor=""
        onPointerDown={(event) => {
          if (!(event.target as Element).closest("[data-stage-object]")) onSelect(null);
        }}
        onPointerMove={track}
        onPointerUp={(event) => release(event, true)}
        onPointerCancel={(event) => release(event, false)}
      >
        {backgroundArtifact?.url && backgroundArtifact.type === "video" ? (
          <video
            className="livento-output-background"
            src={backgroundArtifact.url}
            muted
            autoPlay
            loop
            playsInline
          />
        ) : backgroundArtifact?.url ? (
          <img
            className="livento-output-background"
            src={backgroundArtifact.url}
            alt=""
            draggable={false}
          />
        ) : (
          <div className="livento-output-background livento-output-brand-background" />
        )}
        <div className="livento-output-light" />
        {flatOverlays.map((overlay) =>
          overlay.artifact?.url ? (
            <img
              key={overlay.id}
              className="livento-output-overlay"
              src={overlay.artifact.url}
              alt=""
              draggable={false}
            />
          ) : null,
        )}
        <StageCanvas
          items={items}
          renderItem={({ entry }) => (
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
              ) : entry.source.type === "asset" && entry.source.attachment.artifact?.url ? (
                <img
                  className="livento-output-placed-media"
                  src={entry.source.attachment.artifact.url}
                  alt=""
                  draggable={false}
                />
              ) : null}
              <div
                className={`stage-editor-interactive stage-editor-hit${entry.editable ? "" : " is-locked"}`}
                {...interactive(entry)}
              >
                {chrome(entry)}
              </div>
            </>
          )}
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
      </div>
    </div>
  );
}
