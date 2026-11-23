import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Crop,
  Expand,
  Minus,
  PanelBottom,
  Plus,
  Redo2,
  RotateCcw,
  Scan,
  Shrink,
  SquareDashed,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  Artifact,
  PlaybackConfig,
  SessionAssetAttachment,
  SessionAssetRole,
  StreamSession,
} from "../../types";
import { currentAttachment } from "../../features/studio-actions/sessionBackdrop";
import {
  fitPlayback,
  fullFramePlayback,
  placementPlayback,
} from "../../features/studio-actions/sessionObjects";
import {
  NO_CROP,
  applyFitAction,
  applyQuickAction,
  buildEditorObjects,
  buildFrameObjects,
  croppedObject,
  defaultPlacedObject,
  frameSize,
  lowerZ,
  normalizeFit,
  normalizeObject,
  nudgeFit,
  nudgeObject,
  otherZs,
  presetObject,
  raiseZ,
  readStudioLayout,
  resetPlacedObject,
  rotateObjectBy,
  sameFit,
  sameObject,
  scaleObject,
  uncroppedObject,
  zOf,
  zoomFit,
  type EditorObject,
  type FitAction,
  type PicturePreset,
  type QuickAction,
  type StudioLayoutPatch,
} from "../../studio/stageEditor";
import {
  FIT_ZOOM_MAX,
  FIT_ZOOM_MIN,
  parseOverlayKind,
  type FrameFit,
  type StageCrop,
  type StageObject,
} from "../../studio/stageLayout";
import type { StudioCanvasFormat } from "../../studio/studioComposition";
import { BackgroundMusicSlot } from "./BackgroundMusicSlot";
import { StageEditor, type CropSession, type StageChange, type StageHost } from "./StageEditor";
import { StageToolbar, type ToolbarAction, type ToolbarGroup } from "./StageToolbar";
import { StickerPanel, type PictureKind } from "./StickerPanel";
import { StagePreciseFields } from "./StagePreciseFields";
import { useDebouncedFlush } from "./useDebouncedFlush";

const NUDGE_SAVE_DELAY_MS = 500;
const HISTORY_LIMIT = 50;
// Steps (arrow, zoom, rotate presses) kept while a save is outstanding; more than a held key could
// produce in a slow save is not worth replaying.
const WAITING_STEPS_LIMIT = 200;
const SAVE_FAILED_NOTICE = "Chưa lưu được, khung giữ nguyên như trước. Hãy thử lại.";

// What is saved for one object: a placement (null = its default) or, for the background, a fit.
type Snapshot = { object: StageObject | null; fit: FrameFit | null };
type Step = { id: string; before: Snapshot; after: Snapshot };

function savedSnapshot(entry: EditorObject): Snapshot {
  if (entry.kind === "background")
    return { object: null, fit: entry.placed ? (entry.fit ?? null) : null };
  if (entry.fullFrame && !entry.placed) return { object: null, fit: null };
  if (entry.source.type === "studio")
    return { object: entry.placed ? entry.object : null, fit: null };
  return { object: entry.object, fit: null };
}

function sameSnapshot(a: Snapshot, b: Snapshot) {
  const objects = a.object && b.object ? sameObject(a.object, b.object) : !a.object && !b.object;
  const fits = a.fit && b.fit ? sameFit(a.fit, b.fit) : !a.fit && !b.fit;
  return objects && fits;
}

function applyDraft(entry: EditorObject, draft: StageChange | undefined): EditorObject {
  if (!draft) return entry;
  if (draft.fit) return { ...entry, fit: draft.fit, placed: true };
  if (draft.object) return { ...entry, object: draft.object, placed: true };
  return entry;
}

const isPicture = (entry: EditorObject | undefined) =>
  entry?.source.type === "asset" && entry.kind !== "background";

// "Bố cục khung hình": the background, the host, the order card, the overlay and pictures, edited
// on a preview drawn by the same code as the live frame. Nothing is sent while dragging; the final
// change is saved once on release (put back, with the action's error toast, if the save fails) and
// can be undone. Every change reaches a running broadcast through the manifest poll.
export function SessionObjectEditor({
  stream,
  host,
  liveAvatar,
  hostCount,
  title,
  canvasFormat,
  mediaLibrary,
  sessionAssets,
  canOperate,
  projectEditable,
  busy,
  onSave,
  onUpload,
  onAttach,
  onUpdate,
  onDetach,
}: {
  stream: StreamSession;
  host?: StageHost;
  // Set on the on-air page: the avatar is drawn from the LiveKit video instead of a portrait.
  liveAvatar?: RefObject<HTMLVideoElement | null>;
  hostCount: number;
  title: string;
  canvasFormat: StudioCanvasFormat;
  mediaLibrary: Artifact[];
  sessionAssets: SessionAssetAttachment[];
  canOperate: boolean;
  // The API still accepts layout changes (draft, scheduled, live or paused): the host and the order
  // card can be placed.
  projectEditable: boolean;
  busy: boolean;
  onSave: (input: { studioLayout: StudioLayoutPatch }) => Promise<boolean>;
  onUpload: (file: File) => Promise<Artifact | null>;
  onAttach: (
    artifact: Artifact,
    role: SessionAssetRole,
    playback?: PlaybackConfig,
  ) => Promise<boolean>;
  onUpdate: (attachment: SessionAssetAttachment, playback: PlaybackConfig) => Promise<boolean>;
  onDetach: (attachmentID: string) => Promise<boolean>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, StageChange>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // Arrow keys, wheel steps and the zoom slider wait briefly for more before they are saved.
  const [nudging, setNudging] = useState(false);
  const [orderTagDefault, setOrderTagDefault] = useState<StageObject | null>(null);
  const [aspects, setAspects] = useState<Record<string, number>>({});
  const [cropping, setCropping] = useState<CropSession | null>(null);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [history, setHistory] = useState<{ past: Step[]; future: Step[] }>({
    past: [],
    future: [],
  });
  const [notice, setNotice] = useState("");
  const draftsRef = useRef(drafts);
  const pendingNudge = useRef<string | null>(null);
  const savingNow = useRef(false);
  const lastSaveFailed = useRef(false);
  const waiting = useRef<{ id: string; next: (entry: EditorObject) => StageChange | null }[]>([]);
  const singleHost = hostCount <= 1;
  const studioEditable = canOperate && projectEditable && singleHost;
  const units = frameSize(canvasFormat);

  const studioLayout = useMemo(() => readStudioLayout(stream.metadata), [stream.metadata]);
  const background = currentAttachment(sessionAssets, "background");
  const base = useMemo(() => {
    const frame = buildFrameObjects({
      background,
      assets: sessionAssets,
      canvasFormat,
      aspects,
      editable: canOperate && projectEditable,
    });
    const placed = buildEditorObjects({
      assets: sessionAssets,
      studioLayout,
      canvasFormat,
      orderTagDefault,
      studioEditable,
      assetsEditable: canOperate,
      assetsRemovable: canOperate && projectEditable,
    });
    const [backdrop, ...overlays] = frame[0]?.kind === "background" ? frame : [undefined, ...frame];
    return [
      ...(backdrop ? [backdrop] : []),
      ...placed,
      ...overlays.filter(Boolean),
    ] as EditorObject[];
  }, [
    background,
    sessionAssets,
    studioLayout,
    canvasFormat,
    orderTagDefault,
    aspects,
    studioEditable,
    canOperate,
    projectEditable,
  ]);
  const baseRef = useRef(base);
  baseRef.current = base;
  const objects = useMemo(
    () => base.map((entry) => applyDraft(entry, drafts[entry.id])),
    [base, drafts],
  );
  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const selected = objects.find((entry) => entry.id === selectedId);

  // A picture that was just added becomes the selected one.
  const knownPictures = useRef(
    new Set(base.filter((entry) => isPicture(entry)).map((entry) => entry.id)),
  );
  useEffect(() => {
    const ids = base.filter((entry) => isPicture(entry)).map((entry) => entry.id);
    const added = ids.find((id) => !knownPictures.current.has(id));
    knownPictures.current = new Set(ids);
    if (added) setSelectedId(added);
  }, [base]);

  // Crop mode belongs to one picture: choosing something else (or it disappearing) leaves it.
  useEffect(() => {
    if (cropping && (selectedId !== cropping.id || !objects.some((e) => e.id === cropping.id))) {
      setCropping(null);
    }
  }, [cropping, selectedId, objects]);

  // "Đã lưu" is a confirmation, not a status: it fades.
  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 2500);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const setDraft = useCallback((id: string, change: StageChange | null) => {
    const next = { ...draftsRef.current };
    if (change) next[id] = change;
    else delete next[id];
    draftsRef.current = next;
    setDrafts(next);
  }, []);

  // `savingNow` is the synchronous twin of `saving`: a key pressed in the same tick a save starts
  // must already see it. A save that comes back false (the action has shown its own error toast)
  // is remembered so the steps that waited behind it are not applied to the old picture.
  async function withSaving<T>(action: () => Promise<T>) {
    savingNow.current = true;
    setSaving(true);
    setNotice("");
    try {
      const result = await action();
      lastSaveFailed.current = result === false;
      if (result === false) setNotice(SAVE_FAILED_NOTICE);
      return result;
    } catch (error) {
      lastSaveFailed.current = true;
      setNotice(SAVE_FAILED_NOTICE);
      throw error;
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
  }

  // Writes one object's state through the API call that owns it.
  function persist(entry: EditorObject, snapshot: Snapshot) {
    if (entry.source.type === "studio") {
      const value = snapshot.object ? normalizeObject(snapshot.object, entry.kind) : null;
      return onSave({ studioLayout: { [entry.source.key]: value } });
    }
    const attachment = entry.source.attachment;
    if (entry.kind === "background") {
      return onUpdate(attachment, fitPlayback(attachment.playback_config, snapshot.fit));
    }
    if (!snapshot.object)
      return onUpdate(attachment, fullFramePlayback(attachment.playback_config));
    return onUpdate(
      attachment,
      placementPlayback(attachment.playback_config, parseOverlayKind(entry.kind), snapshot.object),
    );
  }

  // Saves one change and records it for "Hoàn tác". Whatever the outcome the draft is dropped: on
  // success the refreshed session/assets carry the change, on failure the old state comes back.
  async function commit(id: string, change: StageChange) {
    const entry = objectsRef.current.find((item) => item.id === id);
    const savedEntry = baseRef.current.find((item) => item.id === id);
    if (!entry || !savedEntry) return false;
    const before = savedSnapshot(savedEntry);
    const after: Snapshot = {
      object: change.object ? normalizeObject(change.object, entry.kind) : null,
      fit: change.fit ? normalizeFit(change.fit) : null,
    };
    if (sameSnapshot(before, after)) {
      setDraft(id, null);
      return true;
    }
    try {
      const ok = await withSaving(() => persist(entry, after));
      if (ok) {
        setSaved(true);
        setHistory((current) => ({
          past: [...current.past, { id, before, after }].slice(-HISTORY_LIMIT),
          future: [],
        }));
      }
      return ok;
    } finally {
      setDraft(id, null);
    }
  }

  async function travel(direction: "undo" | "redo") {
    if (saving || nudging || cropping) return;
    const stack = direction === "undo" ? history.past : history.future;
    const step = stack.at(-1);
    if (!step) return;
    const entry = objectsRef.current.find((item) => item.id === step.id);
    const drop = (list: Step[]) => list.slice(0, -1);
    if (!entry) {
      setHistory((current) =>
        direction === "undo"
          ? { ...current, past: drop(current.past) }
          : { ...current, future: drop(current.future) },
      );
      return;
    }
    const ok = await withSaving(() =>
      persist(entry, direction === "undo" ? step.before : step.after),
    );
    if (!ok) return;
    setSaved(true);
    setSelectedId(step.id);
    setHistory((current) =>
      direction === "undo"
        ? { past: drop(current.past), future: [...current.future, step] }
        : { past: [...current.past, step], future: drop(current.future) },
    );
  }

  const nudgeSave = useDebouncedFlush(() => {
    const id = pendingNudge.current;
    pendingNudge.current = null;
    setNudging(false);
    const draft = id ? draftsRef.current[id] : undefined;
    if (id && draft) void commit(id, draft);
  }, NUDGE_SAVE_DELAY_MS);

  // The saved state of one object with its draft on top, read now (not at the last render) so
  // several steps applied in the same tick add up.
  function currentEntry(id: string) {
    const entry = baseRef.current.find((item) => item.id === id);
    return entry ? applyDraft(entry, draftsRef.current[id]) : undefined;
  }

  // A small change that waits for more of the same before it is saved as one step. A step that
  // arrives while a save is outstanding, or while another object's change is waiting to be saved,
  // is not dropped: it waits in order and is applied to the saved result once that is settled.
  function stepChange(id: string, next: (entry: EditorObject) => StageChange | null) {
    const entry = currentEntry(id);
    if (cropping || !entry?.editable) return;
    if (savingNow.current || (pendingNudge.current && pendingNudge.current !== id)) {
      if (waiting.current.length < WAITING_STEPS_LIMIT) waiting.current.push({ id, next });
      return;
    }
    const change = next(entry);
    if (!change) return;
    pendingNudge.current = id;
    setNudging(true);
    setNotice("");
    setDraft(id, change);
    nudgeSave.schedule();
  }
  const stepChangeRef = useRef(stepChange);
  stepChangeRef.current = stepChange;

  // Once nothing is being saved or waiting to be saved, the steps that queued up go in. If the save
  // they waited behind failed, they are dropped (the picture is back as it was) and the user is told.
  useEffect(() => {
    if (saving || nudging) return;
    const steps = waiting.current;
    waiting.current = [];
    const failed = lastSaveFailed.current;
    lastSaveFailed.current = false;
    if (!steps.length) return;
    if (failed) {
      setNotice(`${SAVE_FAILED_NOTICE} ${steps.length} thao tác bấm trong lúc lưu đã được bỏ.`);
      return;
    }
    for (const step of steps) stepChangeRef.current(step.id, step.next);
  }, [saving, nudging]);

  function nudge(id: string, key: string, step: number) {
    stepChange(id, (entry) =>
      entry.kind === "background" && entry.fit
        ? { fit: nudgeFit(entry.fit, key, step) }
        : entry.object
          ? { object: nudgeObject(entry.object, key, entry.kind, step) }
          : null,
    );
  }

  // The background is only panned and zoomed, never turned.
  function rotate(id: string, deg: number) {
    stepChange(id, (entry) =>
      entry.kind !== "background" && entry.object
        ? { object: rotateObjectBy(entry.object, deg, entry.kind) }
        : null,
    );
  }

  function scale(id: string, factor: number) {
    stepChange(id, (entry) =>
      entry.kind === "background" && entry.fit
        ? { fit: zoomFit(entry.fit, factor) }
        : entry.object
          ? { object: scaleObject(entry.object, factor, entry.kind) }
          : null,
    );
  }

  function setZoom(id: string, zoom: number) {
    stepChange(id, (entry) => (entry.fit ? { fit: normalizeFit({ ...entry.fit, zoom }) } : null));
  }

  const idle = !saving && !nudging && !busy;

  async function quick(action: QuickAction) {
    if (!selected?.object || !selected.editable || !idle || cropping) return;
    const current = normalizeObject(selected.object, selected.kind);
    const next = applyQuickAction(action, current, selected.kind, otherZs(objects, selected.id));
    if (sameObject(current, next)) return;
    setDraft(selected.id, { object: next });
    await commit(selected.id, { object: next });
  }

  async function fitAction(action: FitAction) {
    if (!selected?.fit || !selected.editable || !idle) return;
    const next = applyFitAction(action, selected.fit);
    if (sameFit(selected.fit, next)) return;
    setDraft(selected.id, { fit: next });
    await commit(selected.id, { fit: next });
  }

  async function preset(kind: PicturePreset) {
    const aspect = selected ? aspects[selected.id] : undefined;
    if (!selected?.object || !aspect || !selected.editable || !idle || cropping) return;
    const next = presetObject(kind, selected.object, units, aspect, selected.kind);
    setDraft(selected.id, { object: next });
    await commit(selected.id, { object: next });
  }

  async function reset() {
    if (!selected || !selected.editable || !idle || cropping) return;
    const before = savedSnapshot(baseRef.current.find((e) => e.id === selected.id) ?? selected);
    // Studio objects and the background go back to their defaults; an overlay back to the whole
    // frame; a sticker or picture to the middle at its default size.
    const after: Snapshot =
      selected.source.type === "studio" ||
      selected.kind === "background" ||
      selected.kind === "overlay"
        ? { object: null, fit: null }
        : { object: resetPlacedObject(selected), fit: null };
    if (sameSnapshot(before, after)) return;
    const ok = await withSaving(() => persist(selected, after));
    if (ok) {
      setSaved(true);
      setHistory((current) => ({
        past: [...current.past, { id: selected.id, before, after }].slice(-HISTORY_LIMIT),
        future: [],
      }));
    }
  }

  async function remove() {
    if (!isPicture(selected) || !selected?.removable || saving) return;
    const id = selected.id;
    const removed = await withSaving(() => onDetach(id));
    if (removed) {
      setSelectedId(null);
      setHistory((current) => ({
        past: current.past.filter((step) => step.id !== id),
        future: current.future.filter((step) => step.id !== id),
      }));
    }
  }

  function startCrop(id: string) {
    const entry = objectsRef.current.find((item) => item.id === id);
    const aspect = aspects[id];
    if (!isPicture(entry) || !entry?.object || !entry.editable || !aspect || !idle) return;
    setSelectedId(id);
    setCropping({
      id,
      full: uncroppedObject(entry.object, units, aspect),
      crop: entry.object.crop ?? NO_CROP,
      aspect,
    });
  }

  async function endCrop(apply: boolean) {
    const session = cropping;
    setCropping(null);
    if (!apply || !session) return;
    const entry = objectsRef.current.find((item) => item.id === session.id);
    if (!entry?.object) return;
    const next = croppedObject(session.full, session.crop, units, session.aspect, entry.kind);
    if (sameObject(normalizeObject(entry.object, entry.kind), next)) return;
    setDraft(session.id, { object: next });
    await commit(session.id, { object: next });
  }

  async function addPicture(artifact: Artifact, kind: PictureKind) {
    const object = defaultPlacedObject(kind, objects);
    return onAttach(artifact, "overlay", placementPlayback(undefined, kind, object));
  }

  const rememberOrderTagDefault = useCallback(
    (object: StageObject) =>
      setOrderTagDefault((current) => (current && sameObject(current, object) ? current : object)),
    [],
  );
  const rememberAspect = useCallback(
    (id: string, aspect: number) =>
      setAspects((current) =>
        Math.abs((current[id] ?? 0) - aspect) < 1e-6 ? current : { ...current, [id]: aspect },
      ),
    [],
  );

  function editorKeyDown(event: KeyboardEvent<HTMLElement>) {
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select")) return;
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === "z" && !event.shiftKey) {
      event.preventDefault();
      void travel("undo");
    } else if ((key === "z" && event.shiftKey) || key === "y") {
      event.preventDefault();
      void travel("redo");
    }
  }

  const zs = selected ? otherZs(objects, selected.id) : [];
  const z = selected ? zOf(selected) : 0;
  const off = !selected?.editable || !idle || Boolean(cropping);
  const aspect = selected ? aspects[selected.id] : undefined;
  const lockedNote = !canOperate
    ? ""
    : !projectEditable
      ? "Phiên đang chuẩn bị nên khung hình tạm khóa. Bạn chỉnh lại được khi phiên lên sóng."
      : !singleHost
        ? "Phiên có nhiều người dẫn nên hệ thống tự xếp vị trí người dẫn."
        : "";

  const hint = cropping
    ? "Kéo các nút ở mép và góc để cắt. Ảnh gốc vẫn được giữ nguyên. Enter để xong, Esc để hủy."
    : !selected
      ? "Chạm vào ảnh nền, người dẫn, thẻ mã đơn hoặc ảnh trên khung để chỉnh. Mọi thay đổi tự lưu."
      : selected.kind === "background"
        ? "Đang chọn: Ảnh nền. Kéo để dời ảnh, kéo góc hoặc chụm 2 ngón để phóng to/thu nhỏ, phím mũi tên để dời 1% (Shift: 5%)."
        : isPicture(selected)
          ? `Đang chọn: ${selected.label}. Kéo để di chuyển (tự hít vào đường gióng, giữ Alt để tắt), kéo góc để đổi cỡ, nút tròn phía trên để xoay, nhấp đúp để cắt. Bàn phím: phím mũi tên để dời, + / - để đổi cỡ, [ / ] để xoay.`
          : `Đang chọn: ${selected.label}. Kéo trên khung, hoặc dùng phím mũi tên để dịch 1% (Shift: 5%).`;

  const historyGroup: ToolbarGroup = {
    key: "history",
    label: "Hoàn tác và hiển thị",
    actions: [
      {
        key: "undo",
        label: "Hoàn tác",
        hint: "Bỏ thay đổi vừa lưu (Ctrl+Z)",
        icon: Undo2,
        disabled: !history.past.length || !idle || Boolean(cropping),
        onClick: () => void travel("undo"),
      },
      {
        key: "redo",
        label: "Làm lại",
        hint: "Áp dụng lại thay đổi vừa hoàn tác (Ctrl+Shift+Z)",
        icon: Redo2,
        disabled: !history.future.length || !idle || Boolean(cropping),
        onClick: () => void travel("redo"),
      },
      {
        key: "safe",
        label: showSafeZone ? "Ẩn vùng an toàn" : "Vùng an toàn",
        hint: "Viền cách mép 5% để chữ và logo không sát mép khung",
        icon: SquareDashed,
        onClick: () => setShowSafeZone((value) => !value),
      },
    ],
  };

  const resetAction: ToolbarAction = {
    key: "reset",
    label: "Đặt lại",
    hint:
      selected?.kind === "background"
        ? "Ảnh nền phủ kín khung, căn giữa như ban đầu"
        : selected?.kind === "overlay"
          ? "Lớp phủ về lại toàn khung như ban đầu"
          : "Về vị trí và cỡ mặc định",
    icon: RotateCcw,
    disabled: off || !selected?.placed,
    onClick: () => void reset(),
  };

  let groups: ToolbarGroup[];
  if (cropping) {
    groups = [
      {
        key: "crop",
        label: "Cắt ảnh",
        actions: [
          {
            key: "crop-done",
            label: "Xong",
            hint: "Áp dụng phần cắt",
            icon: Check,
            onClick: () => void endCrop(true),
          },
          {
            key: "crop-cancel",
            label: "Hủy cắt",
            hint: "Giữ ảnh như trước khi cắt",
            icon: X,
            onClick: () => void endCrop(false),
          },
          {
            key: "crop-clear",
            label: "Bỏ cắt",
            hint: "Hiện lại toàn bộ ảnh",
            icon: Scan,
            onClick: () =>
              setCropping((current) => (current ? { ...current, crop: NO_CROP } : current)),
          },
        ],
      },
    ];
  } else if (selected?.kind === "background") {
    const fit = selected.fit;
    groups = [
      {
        key: "background",
        label: "Chỉnh ảnh nền",
        actions: [
          {
            key: "cover",
            label: "Phủ kín khung",
            hint: "Ảnh lấp đầy khung, có thể cắt bớt mép",
            icon: Expand,
            disabled: off || fit?.mode === "cover",
            onClick: () => void fitAction("cover"),
          },
          {
            key: "contain",
            label: "Hiện trọn ảnh",
            hint: "Thấy toàn bộ ảnh, có thể có viền",
            icon: Shrink,
            disabled: off || fit?.mode === "contain",
            onClick: () => void fitAction("contain"),
          },
          {
            key: "center",
            label: "Căn giữa",
            hint: "Đưa phần giữa ảnh vào giữa khung",
            icon: Scan,
            disabled: off,
            onClick: () => void fitAction("center"),
          },
          {
            key: "zoom-in",
            label: "Phóng to",
            hint: "Phóng ảnh nền to thêm một phần tư",
            icon: ZoomIn,
            disabled: off || (fit?.zoom ?? 1) >= FIT_ZOOM_MAX,
            onClick: () => void fitAction("zoom_in"),
          },
          {
            key: "zoom-out",
            label: "Thu nhỏ",
            hint: "Thu ảnh nền nhỏ lại",
            icon: ZoomOut,
            disabled: off || (fit?.zoom ?? 1) <= FIT_ZOOM_MIN,
            onClick: () => void fitAction("zoom_out"),
          },
          resetAction,
        ],
      },
      historyGroup,
    ];
  } else {
    const picture = isPicture(selected);
    const placement: ToolbarAction[] = [
      {
        key: "center",
        label: "Giữa",
        hint: "Đưa vào giữa khung theo chiều ngang",
        disabled: off,
        onClick: () => void quick("center"),
      },
      {
        key: "left",
        label: "Lệch trái",
        hint: "Đưa sang bên trái",
        disabled: off,
        onClick: () => void quick("left"),
      },
      {
        key: "right",
        label: "Lệch phải",
        hint: "Đưa sang bên phải",
        disabled: off,
        onClick: () => void quick("right"),
      },
      {
        key: "bigger",
        label: "To",
        hint: "Phóng to thêm một phần tư",
        icon: Plus,
        disabled: off,
        onClick: () => void quick("bigger"),
      },
      {
        key: "smaller",
        label: "Nhỏ",
        hint: "Thu nhỏ bớt một phần năm",
        icon: Minus,
        disabled: off,
        onClick: () => void quick("smaller"),
      },
      {
        key: "forward",
        label: "Lên lớp",
        hint: "đưa đối tượng lên trên",
        icon: ArrowUp,
        disabled: off || raiseZ(z, zs) === z,
        onClick: () => void quick("forward"),
      },
      {
        key: "backward",
        label: "Xuống lớp",
        hint: "đưa đối tượng xuống dưới",
        icon: ArrowDown,
        disabled: off || lowerZ(z, zs) === z,
        onClick: () => void quick("backward"),
      },
      resetAction,
    ];
    if (picture && selected?.removable) {
      placement.push({
        key: "remove",
        label: "Gỡ",
        hint: "bỏ đối tượng khỏi phiên",
        icon: Trash2,
        danger: true,
        disabled: off,
        onClick: () => void remove(),
      });
    }
    groups = [{ key: "placement", label: "Chỉnh nhanh đối tượng đang chọn", actions: placement }];
    if (picture) {
      const noShape = off || !aspect;
      groups.push({
        key: "picture",
        label: "Đặt ảnh nhanh và cắt ảnh",
        actions: [
          {
            key: "fit",
            label: "Vừa khung",
            hint: "Ảnh to nhất mà vẫn thấy trọn trong khung",
            icon: Expand,
            disabled: noShape,
            onClick: () => void preset("fit_frame"),
          },
          {
            key: "bottom",
            label: "Đặt dưới đáy",
            hint: "Trải ngang khung, sát mép dưới (ví dụ bàn sản phẩm)",
            icon: PanelBottom,
            disabled: noShape,
            onClick: () => void preset("bottom_band"),
          },
          {
            key: "logo-left",
            label: "Logo góc trái",
            hint: "Thu nhỏ vào góc trên bên trái",
            disabled: noShape,
            onClick: () => void preset("logo_left"),
          },
          {
            key: "logo-right",
            label: "Logo góc phải",
            hint: "Thu nhỏ vào góc trên bên phải",
            disabled: noShape,
            onClick: () => void preset("logo_right"),
          },
          {
            key: "crop",
            label: "Cắt ảnh",
            hint: "Cắt bớt mép ảnh ngay trên khung, không sửa file gốc",
            icon: Crop,
            disabled: noShape,
            onClick: () => selected && startCrop(selected.id),
          },
        ],
      });
    }
    groups.push(historyGroup);
  }

  const status = saving || nudging ? "Đang lưu…" : notice || (saved ? "Đã lưu" : "");

  return (
    <section
      className="session-object-editor"
      aria-label="Bố cục khung hình"
      onKeyDown={editorKeyDown}
    >
      <div className="session-backdrop-head">
        <strong>Bố cục khung hình</strong>
        <small>
          Kéo thả ảnh nền, lớp phủ, người dẫn, thẻ mã đơn và ảnh ngay trên khung. Khung này giống
          hệt khung phát khi lên sóng.
        </small>
      </div>
      <StageEditor
        canvasFormat={canvasFormat}
        title={title}
        host={host}
        liveAvatar={liveAvatar}
        objects={objects}
        selectedId={selected?.id ?? null}
        locked={saving || nudging}
        cropping={cropping}
        showSafeZone={showSafeZone}
        onSelect={setSelectedId}
        onDraft={setDraft}
        onCommit={(id, change) => void commit(id, change)}
        onAbort={(id) => setDraft(id, null)}
        onNudge={nudge}
        onRotate={rotate}
        onScale={scale}
        onOrderTagDefault={rememberOrderTagDefault}
        onAspect={rememberAspect}
        onCropDraft={(crop: StageCrop) =>
          setCropping((current) => (current ? { ...current, crop } : current))
        }
        onCropRequest={startCrop}
        onCropEnd={(apply) => void endCrop(apply)}
      />
      <p
        className="stage-save-status"
        role="status"
        aria-live="polite"
        data-save-status={status}
        data-save-failed={notice && !saving && !nudging ? "" : undefined}
      >
        {status}
      </p>
      {lockedNote && <small className="stage-editor-note">{lockedNote}</small>}
      <StageToolbar
        objects={objects.map(({ id, label, editable }) => ({ id, label, editable }))}
        selectedId={selected?.id ?? null}
        hint={hint}
        groups={groups}
        onSelect={(id) => !cropping && setSelectedId(id)}
      >
        {selected?.editable && !cropping && (
          <StagePreciseFields
            key={selected.id}
            entry={selected}
            disabled={!idle}
            onZoom={(zoom) => setZoom(selected.id, zoom)}
            onCommit={(change) => {
              setDraft(selected.id, change);
              void commit(selected.id, change);
            }}
          />
        )}
      </StageToolbar>
      <StickerPanel
        mediaLibrary={mediaLibrary}
        sessionAssets={sessionAssets}
        editable={canOperate && projectEditable}
        busy={busy || saving}
        onUpload={onUpload}
        onAdd={addPicture}
      />
      <BackgroundMusicSlot
        mediaLibrary={mediaLibrary}
        sessionAssets={sessionAssets}
        editable={canOperate && projectEditable}
        busy={busy || saving}
        onUpload={onUpload}
        onAttach={onAttach}
        onUpdate={onUpdate}
        onDetach={onDetach}
      />
    </section>
  );
}
