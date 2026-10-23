import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Room,
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from "livekit-client";
import type { AIRuntimeMediaSource, StudioLiveKitMedia } from "../../types";

export type LiveKitStageState = "idle" | "connecting" | "connected" | "error";

type ConnectableMedia = Pick<AIRuntimeMediaSource, "livekit_url" | "token"> &
  Partial<Pick<AIRuntimeMediaSource, "ai_host_id" | "position" | "primary" | "role">>;

export function useLiveKitMedia(media: StudioLiveKitMedia) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const secondaryVideoMountRef = useRef<HTMLDivElement>(null);
  const audioMountRef = useRef<HTMLDivElement>(null);
  const roomRefs = useRef<Room[]>([]);
  const audioEnabledRef = useRef(false);
  const sources = useMemo(() => normalizeMediaSources(media), [media]);
  const [state, setState] = useState<LiveKitStageState>("idle");
  const [detail, setDetail] = useState("Chưa mở màn hình người dẫn AI.");
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [connectedSourceCount, setConnectedSourceCount] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    if (sources.length === 0) {
      setState("idle");
      setDetail("Chọn “Xem người dẫn AI” để mở màn hình.");
      setConnectedSourceCount(0);
      setIsSpeaking(false);
      audioEnabledRef.current = false;
      setAudioEnabled(false);
      return;
    }

    let cancelled = false;
    const connectedRooms = new Set<Room>();
    const speakingRooms = new Set<number>();
    const rooms = sources.map(
      () =>
        new Room({
          adaptiveStream: true,
          dynacast: true,
          disconnectOnPageLeave: true,
        }),
    );
    roomRefs.current = rooms;
    setState("connecting");
    setConnectedSourceCount(0);
    setDetail(
      sources.length > 1
        ? `Đang kết nối ${sources.length} người dẫn AI...`
        : "Đang kết nối màn hình người dẫn AI...",
    );

    const updateConnectionState = () => {
      if (cancelled) return;
      const connected = connectedRooms.size;
      setConnectedSourceCount(connected);
      if (connected === 0) {
        setState("idle");
        setDetail("Màn hình người dẫn AI đã đóng.");
        return;
      }
      setState("connected");
      setDetail(
        connected === sources.length
          ? sources.length > 1
            ? `${connected} người dẫn AI đã sẵn sàng.`
            : "Màn hình người dẫn AI đã sẵn sàng."
          : `${connected}/${sources.length} người dẫn AI đã kết nối. Chọn thử lại để khôi phục đủ đội hình.`,
      );
    };

    rooms.forEach((room, sourceIndex) => {
      const attachTrack = (
        track: RemoteTrack,
        _publication: RemoteTrackPublication,
        participant: RemoteParticipant,
      ) => {
        if (track.kind === Track.Kind.Video) {
          if (sourceIndex === 0 && videoRef.current) {
            track.attach(videoRef.current);
            videoRef.current.dataset.participantIdentity = participant.identity;
            return;
          }
          if (secondaryVideoMountRef.current) {
            const element = track.attach() as HTMLVideoElement;
            element.autoplay = true;
            element.playsInline = true;
            element.className = "livekit-stage-secondary-video";
            element.dataset.sourceIndex = String(sourceIndex);
            element.dataset.participantIdentity = participant.identity;
            secondaryVideoMountRef.current.appendChild(element);
          }
        }
        if (track.kind === Track.Kind.Audio && audioMountRef.current) {
          const element = track.attach();
          element.dataset.liventoTrack = track.sid || `audio-${sourceIndex}`;
          element.dataset.sourceIndex = String(sourceIndex);
          element.muted = !audioEnabledRef.current;
          audioMountRef.current.appendChild(element);
        }
      };
      const detachTrack = (track: RemoteTrack) => {
        track.detach().forEach((element) => element.remove());
      };
      room.on(RoomEvent.TrackSubscribed, attachTrack);
      room.on(RoomEvent.TrackUnsubscribed, detachTrack);
      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        if (speakers.length > 0) speakingRooms.add(sourceIndex);
        else speakingRooms.delete(sourceIndex);
        if (!cancelled) setIsSpeaking(speakingRooms.size > 0);
      });
      room.on(RoomEvent.Disconnected, () => {
        connectedRooms.delete(room);
        speakingRooms.delete(sourceIndex);
        if (!cancelled) setIsSpeaking(speakingRooms.size > 0);
        updateConnectionState();
      });
    });

    void Promise.allSettled(
      rooms.map(async (room, index) => {
        const source = sources[index];
        await room.connect(normalizeLiveKitURL(source.livekit_url), source.token, {
          autoSubscribe: true,
        });
        if (!cancelled) {
          connectedRooms.add(room);
          updateConnectionState();
        }
      }),
    ).then((results) => {
      if (cancelled || connectedRooms.size > 0) return;
      const rejected = results.find(
        (result): result is PromiseRejectedResult => result.status === "rejected",
      );
      setState("error");
      setDetail(
        rejected?.reason instanceof Error
          ? rejected.reason.message
          : "Không thể mở màn hình người dẫn AI.",
      );
    });

    return () => {
      cancelled = true;
      rooms.forEach((room) => {
        room.removeAllListeners();
        void room.disconnect();
      });
      roomRefs.current = [];
      setIsSpeaking(false);
      if (videoRef.current) videoRef.current.srcObject = null;
      secondaryVideoMountRef.current?.replaceChildren();
      audioMountRef.current?.replaceChildren();
    };
  }, [sources]);

  const toggleAudio = useCallback(async () => {
    const rooms = roomRefs.current;
    if (!audioEnabledRef.current) {
      try {
        if (rooms.length > 0) await Promise.all(rooms.map((room) => room.startAudio()));
        audioMountRef.current?.querySelectorAll("audio").forEach((element) => {
          element.muted = false;
        });
        audioEnabledRef.current = true;
        setAudioEnabled(true);
        if (rooms.length === 0) setDetail("Âm thanh nền đã bật.");
      } catch {
        setDetail("Trình duyệt đang chặn âm thanh. Hãy cho phép âm thanh cho trang này.");
      }
      return;
    }
    audioMountRef.current?.querySelectorAll("audio").forEach((element) => {
      element.muted = true;
    });
    audioEnabledRef.current = false;
    setAudioEnabled(false);
    if (rooms.length === 0) setDetail("Âm thanh nền đã tắt.");
  }, []);

  return {
    videoRef,
    secondaryVideoMountRef,
    audioMountRef,
    state,
    detail,
    audioEnabled,
    toggleAudio,
    sourceCount: sources.length,
    connectedSourceCount,
    isSpeaking,
  };
}

function normalizeMediaSources(media: StudioLiveKitMedia): ConnectableMedia[] {
  const normalized: ConnectableMedia[] = Array.isArray(media)
    ? (media as AIRuntimeMediaSource[])
        .filter((source) => Boolean(source.livekit_url?.trim() && source.token?.trim()))
        .map((source) => ({
          livekit_url: source.livekit_url.trim(),
          token: source.token.trim(),
          ai_host_id: source.ai_host_id,
          role: source.role,
          position: source.position,
          primary: source.primary,
        }))
    : media?.livekit_url?.trim() && media?.token?.trim()
      ? [
          {
            livekit_url: media.livekit_url.trim(),
            token: media.token.trim(),
            position: 0,
            primary: true,
          },
        ]
      : [];
  return normalized.sort((left, right) => {
    if (Boolean(left.primary) !== Boolean(right.primary)) return left.primary ? -1 : 1;
    return (left.position ?? 0) - (right.position ?? 0);
  });
}

function normalizeLiveKitURL(value: string) {
  if (value.startsWith("http://")) return `ws://${value.slice("http://".length)}`;
  if (value.startsWith("https://")) return `wss://${value.slice("https://".length)}`;
  return value;
}
