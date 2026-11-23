import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import {
  Room,
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from "livekit-client";
import {
  studioCanvasClass,
  studioCastClass,
  type StudioCanvasFormat,
} from "./studio/studioComposition";
import { OrderCodeTag } from "./OrderCodeTag";
import {
  createChromaRenderer,
  parseChromaConfig,
  placementRect,
  withAvatarLayout,
  type ChromaConfig,
} from "./chromaKey";
import { unwrapManifest } from "./layoutManifestEnvelope";
import { MANIFEST_POLL_MS, mergePolledManifest } from "./layoutManifestPoll";
import { StageCanvas, type StageItem } from "./studio/StageCanvas";
import {
  cropCss,
  fitCss,
  parseFrameFit,
  parseOverlayKind,
  parseStageObject,
  stageZ,
  type FrameFit,
  type StageObject,
  type StageOverlayKind,
} from "./studio/stageLayout";
import "./studio-layout-page.scss";
import "./studio-layout.scss";

type LayoutAsset = {
  attachment_id: string;
  role:
    | "background"
    | "primary_video"
    | "intro"
    | "outro"
    | "overlay"
    | "product_showcase"
    | "audio_track";
  sort_order: number;
  type: "image" | "video" | "audio" | "frame";
  url: string;
  display_name?: string;
  playback: {
    loop?: boolean;
    autoplay?: boolean;
    volume?: number;
    start_offset_ms?: number;
    ducking_enabled?: boolean;
    ducking_level?: number;
    fade_ms?: number;
    // Placed overlay/sticker/image; absent = full-frame object-fit contain as before.
    layout?: StageObject & { kind?: StageOverlayKind };
    // Framing of a full-frame background/overlay; absent = cover (background) / contain (overlay).
    fit?: FrameFit;
  };
};

type PlacedOverlay = StageItem & { asset: LayoutAsset };

type LayoutManifest = {
  stream_session_id: string;
  title: string;
  canvas_format?: StudioCanvasFormat;
  // minimal: only the avatar full-bleed (like LiveKit's default grid) plus the order-code tag.
  minimal?: boolean;
  // Public read-only token for /overlay; "" when the overlay does not apply to this session.
  overlay_token?: string;
  // Solid-colour avatar background to remove client-side (WebRTC video has no alpha channel).
  chroma?: {
    key: string;
    similarity?: number;
    smoothness?: number;
    spill?: number;
    width_pct?: number;
    center_x_pct?: number;
    bottom_pct?: number;
  };
  // Per-session placement of the keyed avatar and the order-code card; absent = CSS/chroma defaults.
  layout?: { avatar?: StageObject; order_tag?: StageObject };
  cast?: Array<{ ai_host_id: string; role: "primary" | "cohost"; position: number }>;
  assets?: LayoutAsset[];
  media_sources?: Array<{
    ai_host_id: string;
    role: "primary" | "cohost";
    position: number;
    primary: boolean;
    livekit_url: string;
    token: string;
  }>;
};

// readRendererConfig only accepts manifest URLs under this prefix, so overlay polls share the
// manifest's origin and API base.
const OVERLAY_API_PREFIX = "/api/v1/studio-layout/";

type RendererConfig = { livekitURL: string; token: string; manifestURL: string };

function StudioOutput() {
  const config = useMemo(readRendererConfig, []);
  const videoMountRef = useRef<HTMLDivElement>(null);
  const audioMountRef = useRef<HTMLDivElement>(null);
  const [manifest, setManifest] = useState<LayoutManifest | null>(null);
  const [status, setStatus] = useState("Đang chuẩn bị khung phát…");
  const [kolSpeaking, setKolSpeaking] = useState(false);
  const [participantVideoCount, setParticipantVideoCount] = useState(0);
  const [chromaLive, setChromaLive] = useState(false);

  useEffect(() => {
    if (!config) {
      setStatus("Thiếu thông tin khung phát.");
      return;
    }
    let disposed = false;
    const rooms: Room[] = [];
    const speakingRooms = new Set<number>();
    const updateVideoTrackCount = () => {
      if (!disposed) {
        setParticipantVideoCount(
          videoMountRef.current?.querySelectorAll(".livento-output-participant-video").length ?? 0,
        );
      }
    };

    const detachTrack = (track: RemoteTrack) => {
      track.detach().forEach((element) => element.remove());
      updateVideoTrackCount();
    };

    const connectSource = async (livekitURL: string, token: string, sourceIndex: number) => {
      const room = new Room({
        adaptiveStream: false,
        dynacast: false,
        disconnectOnPageLeave: true,
      });
      rooms.push(room);
      room.on(
        RoomEvent.TrackSubscribed,
        (
          track: RemoteTrack,
          _publication: RemoteTrackPublication,
          participant: RemoteParticipant,
        ) => {
          if (track.kind === Track.Kind.Video && videoMountRef.current) {
            const element = track.attach() as HTMLVideoElement;
            element.autoplay = true;
            element.playsInline = true;
            element.dataset.participantIdentity = participant.identity;
            element.dataset.sourceIndex = String(sourceIndex);
            element.className = "livento-output-participant-video";
            videoMountRef.current.appendChild(element);
            updateVideoTrackCount();
          }
          if (track.kind === Track.Kind.Audio && audioMountRef.current) {
            const element = track.attach();
            element.autoplay = true;
            element.dataset.participantIdentity = participant.identity;
            element.dataset.sourceIndex = String(sourceIndex);
            audioMountRef.current.appendChild(element);
          }
        },
      );
      room.on(RoomEvent.TrackUnsubscribed, detachTrack);
      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        if (speakers.length > 0) speakingRooms.add(sourceIndex);
        else speakingRooms.delete(sourceIndex);
        setKolSpeaking(speakingRooms.size > 0);
      });
      await room.connect(normalizeLiveKitURL(livekitURL), token, { autoSubscribe: true });
    };

    const boot = async () => {
      try {
        const response = await fetch(config.manifestURL, {
          credentials: "omit",
          cache: "no-store",
        });
        if (!response.ok) throw new Error(`manifest ${response.status}`);
        const nextManifest = unwrapManifest<LayoutManifest>(await response.json());
        if (disposed) return;
        setManifest(nextManifest);
        const sources = [
          { livekitURL: config.livekitURL, token: config.token },
          ...(nextManifest.media_sources ?? []).map((source) => ({
            livekitURL: source.livekit_url,
            token: source.token,
          })),
        ];
        const connections = await Promise.allSettled(
          sources.map((source, index) => connectSource(source.livekitURL, source.token, index)),
        );
        if (disposed) return;
        if (connections.some((connection) => connection.status === "rejected")) {
          throw new Error("incomplete cast connection");
        }
        setStatus("");
        const expectedVideos = Math.max(1, nextManifest.cast?.length ?? 1);
        const ready = await waitForParticipantVideos(expectedVideos, 8_000);
        if (!ready) throw new Error("incomplete cast media");
        if (
          expectedVideos === 1 &&
          nextManifest.minimal !== true &&
          parseChromaConfig(nextManifest.chroma)
        ) {
          await waitForChromaSettled(5_000);
        }
        await waitForFirstPaint();
        console.log("START_RECORDING");
      } catch {
        if (!disposed) setStatus("Không thể mở khung phát Livento.");
      }
    };
    void boot();

    return () => {
      disposed = true;
      rooms.forEach((room) => {
        room.removeAllListeners();
        void room.disconnect();
      });
      videoMountRef.current?.replaceChildren();
      audioMountRef.current?.replaceChildren();
      console.log("END_RECORDING");
    };
  }, [config]);

  // Studio edits (placement, pictures, music volume) reach the air by re-reading the manifest; the
  // first manifest alone decides the LiveKit connections.
  const manifestURL = config?.manifestURL;
  useEffect(() => {
    if (!manifestURL) return;
    let disposed = false;
    const poll = async () => {
      try {
        const response = await fetch(manifestURL, { credentials: "omit", cache: "no-store" });
        if (!response.ok || disposed) return;
        const next = unwrapManifest<LayoutManifest>(await response.json());
        if (!disposed) setManifest((current) => mergePolledManifest(current, next));
      } catch {
        // A missed poll keeps the last layout on air; the next one catches up.
      }
    };
    const timer = window.setInterval(() => void poll(), MANIFEST_POLL_MS);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [manifestURL]);

  const minimal = manifest?.minimal === true;
  const avatarLayout = useMemo(() => parseStageObject(manifest?.layout?.avatar), [manifest]);
  const orderTagLayout = useMemo(() => parseStageObject(manifest?.layout?.order_tag), [manifest]);
  const chromaConfig = useMemo(() => {
    const base = parseChromaConfig(manifest?.chroma);
    return base && withAvatarLayout(base, avatarLayout);
  }, [manifest, avatarLayout]);
  // Keying is single-avatar only: with several cast videos the page keeps the raw (unkeyed) layout.
  const chromaWanted = chromaConfig !== null && !minimal && participantVideoCount <= 1;
  // Moving the avatar live must not restart the keyed canvas (the raw green video would show for a
  // frame), so the renderer reads the current config from a ref and only the key being on or off
  // restarts it.
  const chromaRef = useRef(chromaConfig);
  chromaRef.current = chromaConfig;
  const hasChroma = chromaConfig !== null;
  // An avatar without a key is still placed where Studio's stage editor put it; before, the saved
  // layout only reached keyed avatars and every other avatar fell back to the CSS band.
  const placeRawAvatar =
    avatarLayout !== undefined && !chromaWanted && !minimal && participantVideoCount <= 1;

  useEffect(() => {
    const mount = videoMountRef.current;
    const stage = mount?.parentElement;
    if (!placeRawAvatar || !avatarLayout || !mount || !stage) return;
    let current: HTMLVideoElement | null = null;
    const place = () => {
      const video = current;
      if (!video || !video.videoWidth || !stage.clientWidth || !stage.clientHeight) return;
      const rect = placementRect(
        video.videoWidth,
        video.videoHeight,
        stage.clientWidth,
        stage.clientHeight,
        {
          widthPct: avatarLayout.w_pct,
          centerXPct: avatarLayout.x_pct,
          centerYPct: avatarLayout.y_pct,
          bottomPct: 0,
        },
      );
      mount.style.inset = "auto";
      mount.style.left = `${(rect.x / stage.clientWidth) * 100}%`;
      mount.style.top = `${(rect.y / stage.clientHeight) * 100}%`;
      mount.style.width = `${(rect.width / stage.clientWidth) * 100}%`;
      mount.style.height = `${(rect.height / stage.clientHeight) * 100}%`;
      mount.style.transform = avatarLayout.rotation_deg
        ? `rotate(${avatarLayout.rotation_deg}deg)`
        : "";
      video.style.width = "100%";
      video.style.height = "100%";
    };
    const sync = () => {
      const video = mount.querySelector<HTMLVideoElement>("video.livento-output-participant-video");
      if (video === current) return;
      current?.removeEventListener("loadedmetadata", place);
      current?.removeEventListener("resize", place);
      current = video;
      current?.addEventListener("loadedmetadata", place);
      current?.addEventListener("resize", place);
      place();
    };
    const mutations = new MutationObserver(sync);
    mutations.observe(mount, { childList: true });
    const sizes = new ResizeObserver(place);
    sizes.observe(stage);
    sync();
    return () => {
      mutations.disconnect();
      sizes.disconnect();
      current?.removeEventListener("loadedmetadata", place);
      current?.removeEventListener("resize", place);
      current?.style.removeProperty("width");
      current?.style.removeProperty("height");
      for (const property of ["inset", "left", "top", "width", "height", "transform"]) {
        mount.style.removeProperty(property);
      }
    };
  }, [placeRawAvatar, avatarLayout]);

  useEffect(() => {
    const mount = videoMountRef.current;
    if (!hasChroma || !chromaWanted || !mount) return;
    let current: HTMLVideoElement | null = null;
    let stop: (() => void) | null = null;
    const sync = () => {
      const video = mount.querySelector<HTMLVideoElement>("video.livento-output-participant-video");
      if (video === current) return;
      stop?.();
      current = video;
      stop = video
        ? startKeyedAvatar(mount, video, () => chromaRef.current as ChromaConfig, setChromaLive)
        : null;
    };
    const observer = new MutationObserver(sync);
    observer.observe(mount, { childList: true });
    sync();
    return () => {
      observer.disconnect();
      stop?.();
    };
  }, [hasChroma, chromaWanted]);

  const assets = manifest?.assets ?? [];
  const background = findLastAsset(assets, "background");
  const projectVideo = findLastAssetForRoles(assets, ["primary_video", "product_showcase"]);
  const placedOverlays: PlacedOverlay[] = [];
  const flatOverlays: LayoutAsset[] = [];
  for (const asset of assets.filter((candidate) => candidate.role === "overlay")) {
    const object = parseStageObject(asset.playback.layout);
    if (object) {
      const kind = parseOverlayKind(asset.playback.layout?.kind);
      placedOverlays.push({ id: asset.attachment_id, kind, object, asset });
    } else flatOverlays.push(asset);
  }
  const audioTrack = findLastAsset(assets, "audio_track");
  const effectiveCastCount = Math.max(1, participantVideoCount);
  const canvasFormat = manifest?.canvas_format ?? "portrait";
  const compositionClass = studioCastClass(effectiveCastCount, Boolean(projectVideo));

  const overlayToken = manifest?.overlay_token?.trim() ?? "";
  const stageClass = `livento-output-stage ${studioCanvasClass(canvasFormat)} ${
    minimal ? "is-minimal" : chromaLive ? "is-chroma" : compositionClass
  }`;

  return (
    <main className={stageClass}>
      {!minimal &&
        (background ? (
          <AssetMedia
            asset={background}
            className="livento-output-background"
            style={framingStyle(background)}
            muted
          />
        ) : (
          <div className="livento-output-background livento-output-brand-background" />
        ))}
      {!minimal && <div className="livento-output-light" />}
      {!minimal && projectVideo && (
        <AssetMedia asset={projectVideo} className="livento-output-project-video" />
      )}
      <div
        ref={videoMountRef}
        className={`livento-output-cast livento-output-cast-${Math.min(effectiveCastCount, 4)}`}
        style={
          avatarLayout && (chromaWanted || placeRawAvatar)
            ? { zIndex: stageZ(avatarLayout, "avatar") }
            : undefined
        }
      />
      {!minimal &&
        flatOverlays.map((asset) => (
          <AssetMedia
            key={asset.attachment_id}
            asset={asset}
            className="livento-output-overlay"
            style={framingStyle(asset)}
            muted
          />
        ))}
      {!minimal && placedOverlays.length > 0 && (
        <StageCanvas
          items={placedOverlays}
          renderItem={({ asset, object }) => (
            <AssetMedia
              asset={asset}
              className="livento-output-placed-media"
              style={object.crop ? cropCss(object.crop) : undefined}
              muted
            />
          )}
        />
      )}
      {!minimal && manifest && (
        <div className="livento-output-title">
          <span>LIVENTO · Người dẫn AI</span>
          <strong>{manifest.title || "AI Livestream"}</strong>
        </div>
      )}
      {!minimal && (
        <div className="livento-output-live">
          <i /> LIVE
        </div>
      )}
      {overlayToken && (
        <OrderCodeTag
          overlayUrl={`${OVERLAY_API_PREFIX}${encodeURIComponent(overlayToken)}/overlay`}
          layout={orderTagLayout}
        />
      )}
      {status && (
        <div className="livento-output-status">
          <b>LIVENTO</b>
          <span>{status}</span>
        </div>
      )}
      <div ref={audioMountRef} className="livento-output-audio" aria-hidden="true" />
      {audioTrack && (
        <AssetMedia
          key={audioTrack.attachment_id}
          asset={audioTrack}
          className="livento-output-audio"
          ducked={kolSpeaking}
        />
      )}
    </main>
  );
}

// A saved fit frames a full-frame picture; without one the stage CSS default applies.
function framingStyle(asset: LayoutAsset): CSSProperties | undefined {
  const fit = parseFrameFit(asset.playback.fit);
  return fit ? fitCss(fit) : undefined;
}

function AssetMedia({
  asset,
  className,
  style,
  ducked = false,
  muted = false,
}: {
  asset: LayoutAsset;
  className: string;
  style?: CSSProperties;
  ducked?: boolean;
  muted?: boolean;
}) {
  const ref = useRef<HTMLMediaElement>(null);
  const setMediaRef = (element: HTMLMediaElement | null) => {
    ref.current = element;
  };
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.volume = clampVolume(asset.playback.volume);
    element.muted = muted;
    if (asset.playback.autoplay !== false) void element.play().catch(() => undefined);
    else element.pause();
  }, [asset, muted]);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const setStartOffset = () => {
      const offset = Number(asset.playback.start_offset_ms ?? 0);
      if (Number.isFinite(offset) && offset > 0) element.currentTime = Math.max(0, offset / 1_000);
    };
    if (element.readyState >= 1) setStartOffset();
    else element.addEventListener("loadedmetadata", setStartOffset, { once: true });
    return () => element.removeEventListener("loadedmetadata", setStartOffset);
  }, [asset.attachment_id, asset.playback.start_offset_ms]);
  useEffect(() => {
    const element = ref.current;
    if (!element || asset.type !== "audio") return;
    return rampMediaVolume(element, playbackVolume(asset, ducked), asset.playback.fade_ms ?? 320);
  }, [asset, ducked]);
  if (asset.type === "image" || asset.type === "frame") {
    return <img className={className} src={asset.url} alt="" style={style} />;
  }
  if (asset.type === "audio") {
    return (
      <audio
        ref={setMediaRef}
        className={className}
        src={asset.url}
        autoPlay={asset.playback.autoplay !== false}
        loop={asset.playback.loop ?? true}
        muted={muted}
      />
    );
  }
  return (
    <video
      ref={setMediaRef}
      className={className}
      style={style}
      src={asset.url}
      autoPlay={asset.playback.autoplay !== false}
      playsInline
      loop={asset.playback.loop ?? true}
      muted={muted}
    />
  );
}

function readRendererConfig(): RendererConfig | null {
  // OBS launch capabilities live in the URL fragment so the browser does not
  // send them to CDN/reverse-proxy access logs. LiveKit Egress keeps its legacy
  // query-string injection path for compatibility.
  const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const query = new URLSearchParams(window.location.search);
  const value = (key: string) => fragment.get(key)?.trim() || query.get(key)?.trim() || "";
  const livekitURL = value("url");
  const token = value("token");
  const manifestURL = value("manifest");
  if (!livekitURL || !token || !manifestURL || !manifestURL.startsWith(OVERLAY_API_PREFIX))
    return null;
  return { livekitURL, token, manifestURL };
}

function findLastAsset(assets: LayoutAsset[], role: LayoutAsset["role"]) {
  return [...assets].reverse().find((asset) => asset.role === role);
}

function findLastAssetForRoles(assets: LayoutAsset[], roles: LayoutAsset["role"][]) {
  return [...assets].reverse().find((asset) => roles.includes(asset.role));
}

function clampVolume(value?: number) {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value as number));
}

function playbackVolume(asset: LayoutAsset, ducked: boolean) {
  const base = clampVolume(asset.playback.volume);
  if (!ducked || asset.playback.ducking_enabled === false) return base;
  return base * clampVolume(asset.playback.ducking_level ?? 0.28);
}

function rampMediaVolume(element: HTMLMediaElement, target: number, durationMS: number) {
  const start = element.volume;
  const duration = Math.max(80, Math.min(5_000, Number.isFinite(durationMS) ? durationMS : 320));
  const startedAt = performance.now();
  let frame = 0;
  let cancelled = false;
  const tick = (now: number) => {
    if (cancelled) return;
    const progress = Math.min(1, (now - startedAt) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    element.volume = clampVolume(start + (target - start) * eased);
    if (progress < 1) frame = window.requestAnimationFrame(tick);
  };
  frame = window.requestAnimationFrame(tick);
  return () => {
    cancelled = true;
    window.cancelAnimationFrame(frame);
  };
}

function normalizeLiveKitURL(value: string) {
  if (value.startsWith("http://")) return `ws://${value.slice(7)}`;
  if (value.startsWith("https://")) return `wss://${value.slice(8)}`;
  return value;
}

async function waitForFirstPaint() {
  if (document.fonts?.ready) await document.fonts.ready;
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
  const media = [
    ...document.querySelectorAll<HTMLImageElement | HTMLVideoElement>(
      ".livento-output-stage img, .livento-output-stage video",
    ),
  ];
  await Promise.race([
    Promise.all(
      media.map(
        (element) =>
          new Promise<void>((resolve) => {
            if (
              (element instanceof HTMLImageElement && element.complete) ||
              (element instanceof HTMLVideoElement && element.readyState >= 2)
            ) {
              resolve();
              return;
            }
            const done = () => resolve();
            element.addEventListener("load", done, { once: true });
            element.addEventListener("loadeddata", done, { once: true });
            element.addEventListener("error", done, { once: true });
          }),
      ),
    ),
    new Promise<void>((resolve) => window.setTimeout(resolve, 5_000)),
  ]);
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

// Draws the participant <video> into a transparent WebGL canvas. The raw video stays in the DOM
// (opacity 0 via .is-chroma) so it keeps decoding; it is hidden only once a keyed frame exists.
function startKeyedAvatar(
  mount: HTMLElement,
  video: HTMLVideoElement,
  getConfig: () => ChromaConfig,
  onLive: (live: boolean) => void,
) {
  const canvas = document.createElement("canvas");
  const renderer = createChromaRenderer(canvas);
  if (!renderer) {
    mount.dataset.chromaState = "failed";
    return () => {
      delete mount.dataset.chromaState;
    };
  }
  canvas.className = "livento-output-chroma-avatar";
  canvas.setAttribute("aria-hidden", "true");
  mount.appendChild(canvas);

  let handle = 0;
  let stopped = false;
  let placedKey = "";
  const place = () => {
    const stage = mount.parentElement;
    if (!stage) return;
    const { videoWidth, videoHeight } = video;
    const { clientWidth, clientHeight } = stage;
    const config = getConfig();
    const key = `${videoWidth}x${videoHeight}@${clientWidth}x${clientHeight}:${config.widthPct},${config.centerXPct},${config.centerYPct},${config.bottomPct},${config.rotationDeg}`;
    if (key === placedKey) return;
    placedKey = key;
    canvas.style.transform = config.rotationDeg ? `rotate(${config.rotationDeg}deg)` : "";
    const rect = placementRect(
      video.videoWidth,
      video.videoHeight,
      stage.clientWidth,
      stage.clientHeight,
      config,
    );
    canvas.style.left = `${(rect.x / stage.clientWidth) * 100}%`;
    canvas.style.top = `${(rect.y / stage.clientHeight) * 100}%`;
    canvas.style.width = `${(rect.width / stage.clientWidth) * 100}%`;
    canvas.style.height = `${(rect.height / stage.clientHeight) * 100}%`;
  };
  const schedule = () => {
    handle =
      "requestVideoFrameCallback" in video
        ? video.requestVideoFrameCallback(tick)
        : window.requestAnimationFrame(tick);
  };
  const tick = () => {
    if (stopped) return;
    if (video.readyState >= 2 && video.videoWidth > 0) {
      place();
      renderer.render(video, getConfig());
      if (!mount.dataset.chromaState) {
        mount.dataset.chromaState = "ready";
        onLive(true);
      }
    }
    schedule();
  };
  schedule();

  return () => {
    stopped = true;
    if ("cancelVideoFrameCallback" in video) video.cancelVideoFrameCallback(handle);
    else window.cancelAnimationFrame(handle);
    renderer.dispose();
    canvas.remove();
    delete mount.dataset.chromaState;
    onLive(false);
  };
}

// Resolves once the keyed canvas drew its first frame (or WebGL failed and the raw video shows).
function waitForChromaSettled(timeoutMS: number) {
  const mount = document.querySelector<HTMLElement>(".livento-output-cast");
  if (!mount || mount.dataset.chromaState) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const finish = () => {
      window.clearTimeout(timer);
      observer.disconnect();
      resolve();
    };
    const observer = new MutationObserver(() => {
      if (mount.dataset.chromaState) finish();
    });
    observer.observe(mount, { attributes: true, attributeFilter: ["data-chroma-state"] });
    const timer = window.setTimeout(finish, timeoutMS);
  });
}

function waitForParticipantVideos(expectedCount: number, timeoutMS: number) {
  const count = () => document.querySelectorAll(".livento-output-participant-video").length;
  if (count() >= expectedCount) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    const mount = document.querySelector(".livento-output-cast");
    if (!mount) {
      resolve(false);
      return;
    }
    let timer = 0;
    const finish = () => {
      window.clearTimeout(timer);
      observer.disconnect();
      resolve(count() >= expectedCount);
    };
    const observer = new MutationObserver(() => {
      if (count() >= expectedCount) finish();
    });
    observer.observe(mount, { childList: true });
    timer = window.setTimeout(finish, timeoutMS);
  });
}

const root = document.getElementById("studio-layout-root");
if (!root) throw new Error("Missing studio layout root");
createRoot(root).render(<StudioOutput />);
