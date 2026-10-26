import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  CircleStop,
  Download,
  Maximize2,
  Pause,
  Play,
  Radio,
  Repeat2,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { StudioLiveKitMedia } from "../../types";
import {
  campaignDurationSeconds,
  type LivestreamCampaign,
} from "../../studio/greenParadiseCampaign";
import { ActionButton, StatusPill } from "../common";
import { useLiveKitMedia } from "./useLiveKitMedia";
import { useStudioRecorder } from "./useStudioRecorder";

type PlaybackState = "idle" | "playing" | "paused" | "complete";

type CampaignBroadcastStageProps = {
  campaign: LivestreamCampaign;
  media: StudioLiveKitMedia;
  isLive: boolean;
  isBroadcasting: boolean;
  liveAvatarActive: boolean;
  canOperate: boolean;
  onNarrate: (text: string) => void | Promise<void>;
  onInterrupt: () => void | Promise<void>;
};

type PresenterPuppetProps = {
  src: string;
  alt: string;
  hidden: boolean;
};

function formatElapsedTime(seconds: number) {
  const minutes = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const remainingSeconds = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainingSeconds}`;
}

function PresenterPuppet({ src, alt, hidden }: PresenterPuppetProps) {
  const id = useId().replace(/:/g, "");
  const mouthMaskID = `${id}-mouth-mask`;
  const mouthFadeID = `${id}-mouth-fade`;

  return (
    <svg
      className={
        hidden
          ? "campaign-presenter-poster campaign-presenter-puppet is-hidden"
          : "campaign-presenter-poster campaign-presenter-puppet"
      }
      viewBox="0 0 1280 720"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={alt}
      aria-hidden={hidden || undefined}
    >
      <defs>
        <radialGradient id={mouthFadeID}>
          <stop offset="58%" stopColor="white" />
          <stop offset="100%" stopColor="black" />
        </radialGradient>
        <mask id={mouthMaskID} maskUnits="userSpaceOnUse">
          <ellipse cx="640" cy="249" rx="42" ry="20" fill={`url(#${mouthFadeID})`} />
        </mask>
      </defs>
      <image
        className="campaign-puppet-layer campaign-puppet-body"
        href={src}
        width="1280"
        height="720"
      />
      <g className="campaign-puppet-layer campaign-puppet-mouth" mask={`url(#${mouthMaskID})`}>
        <image href={src} width="1280" height="720" />
      </g>
    </svg>
  );
}

export function CampaignBroadcastStage({
  campaign,
  media,
  isLive,
  isBroadcasting,
  liveAvatarActive,
  canOperate,
  onNarrate,
  onInterrupt,
}: CampaignBroadcastStageProps) {
  const stageRef = useRef<HTMLElement>(null);
  const masterPreviewRef = useRef<HTMLVideoElement>(null);
  const showcaseRef = useRef<HTMLVideoElement>(null);
  const presenterPreviewRef = useRef<HTMLVideoElement>(null);
  const presenterContinuationRef = useRef<HTMLVideoElement>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const runIDRef = useRef(0);
  const loopPreviewRef = useRef(false);
  const [playbackState, setPlaybackState] = useState<PlaybackState>("idle");
  const [currentCueIndex, setCurrentCueIndex] = useState(0);
  const [cueEpoch, setCueEpoch] = useState(0);
  const [cueElapsed, setCueElapsed] = useState(0);
  const [showcaseActive, setShowcaseActive] = useState(false);
  const [presenterContinuationActive, setPresenterContinuationActive] = useState(false);
  const [onAirArmed, setOnAirArmed] = useState(false);
  const [confirmOnAir, setConfirmOnAir] = useState(false);
  const [playbackNotice, setPlaybackNotice] = useState("Sẵn sàng chạy thử chiến dịch.");
  const [loopPreview, setLoopPreview] = useState(false);
  const liveKit = useLiveKitMedia(media);
  const recorder = useStudioRecorder();

  const currentCue = campaign.cues[currentCueIndex];
  const totalDuration = useMemo(() => campaignDurationSeconds(campaign), [campaign]);
  const elapsedBeforeCue = useMemo(
    () =>
      campaign.cues
        .slice(0, currentCueIndex)
        .reduce((total, cue) => total + cue.durationSeconds, 0),
    [campaign.cues, currentCueIndex],
  );
  const overallProgress = Math.min(100, ((elapsedBeforeCue + cueElapsed) / totalDuration) * 100);
  const providerPlayback = liveAvatarActive && liveKit.state === "connected";
  const useMasterPreview = Boolean(campaign.masterPreviewVideo) && !providerPlayback;
  const requiresOnAirConfirmation = isLive && providerPlayback;
  const onAir = isBroadcasting && providerPlayback;
  const isSpeaking = playbackState === "playing";
  const stageStatus = onAir
    ? "ĐANG PHÁT"
    : providerPlayback
      ? isLive
        ? "SẴN SÀNG LÊN SÓNG"
        : "AVATAR TRỰC TIẾP"
      : "BẢN DỰNG XEM TRƯỚC";
  const onAirConfirmationPending = requiresOnAirConfirmation && !onAirArmed;

  useEffect(() => {
    loopPreviewRef.current = loopPreview;
  }, [loopPreview]);

  useEffect(() => {
    if (playbackState !== "playing" || !currentCue) return;

    const runID = ++runIDRef.current;
    const startedAt = performance.now();
    const previewLeadIn = campaign.previewLeadInSeconds ?? 0;
    const leadInRemaining = Math.max(0, previewLeadIn - elapsedBeforeCue);
    setCueElapsed(0);

    if (useMasterPreview) {
      const video = masterPreviewRef.current;
      const showcaseStart = campaign.showcaseStartSeconds ?? 15;
      const showcaseEnd = campaign.showcaseEndSeconds ?? totalDuration - 5;
      const showProject = elapsedBeforeCue >= showcaseStart && elapsedBeforeCue < showcaseEnd;
      setShowcaseActive(showProject);
      setPlaybackNotice("Đang phát bản dựng hai người dẫn với giọng gốc và nhạc nền dự án.");

      const playMaster = () => {
        if (!video || runIDRef.current !== runID) return;
        const lastFrame = Math.max(0, video.duration - 0.04);
        video.currentTime = Math.min(elapsedBeforeCue, lastFrame);
        video.muted = false;
        video.volume = 1;
        void video.play().catch(() => {
          if (runIDRef.current === runID) {
            setPlaybackNotice(
              "Trình duyệt đang chặn âm thanh. Hãy nhấn Tiếp tục đoạn này để cho phép phát.",
            );
            setPlaybackState("paused");
          }
        });
      };

      if (video?.readyState && video.readyState >= 1) playMaster();
      else video?.addEventListener("loadedmetadata", playMaster, { once: true });

      const progressTimer = window.setInterval(() => {
        const elapsed = (performance.now() - startedAt) / 1000;
        setCueElapsed(Math.min(currentCue.durationSeconds, elapsed));
      }, 250);
      const cueTimer = window.setTimeout(() => {
        if (runIDRef.current !== runID) return;
        if (currentCueIndex < campaign.cues.length - 1) {
          setCurrentCueIndex((index) => index + 1);
          setCueEpoch((epoch) => epoch + 1);
          return;
        }
        setCueElapsed(currentCue.durationSeconds);
        setPlaybackState("complete");
        setShowcaseActive(false);
        setPlaybackNotice(
          loopPreviewRef.current
            ? "Đã hoàn tất bản dựng và đang chuẩn bị phát lại từ đầu."
            : "Đã hoàn tất bản dựng hai người dẫn.",
        );
        if (loopPreviewRef.current) {
          setCurrentCueIndex(0);
          setCueEpoch((epoch) => epoch + 1);
          setPlaybackState("playing");
        }
      }, currentCue.durationSeconds * 1000);

      return () => {
        runIDRef.current += 1;
        window.clearInterval(progressTimer);
        window.clearTimeout(cueTimer);
        video?.removeEventListener("loadedmetadata", playMaster);
        video?.pause();
      };
    }

    setPlaybackNotice(
      providerPlayback
        ? leadInRemaining > 0
          ? "Người dẫn AI đang chuẩn bị trước khi bắt đầu phần giới thiệu."
          : "LiveAvatar đang đọc kịch bản bằng giọng đã cấu hình."
        : campaign.presenterAudioFromVideo
          ? "Đang phát giọng gốc của video Người dẫn AI cùng nhạc nền dự án."
          : leadInRemaining > 0
            ? "Người dẫn AI đang chuẩn bị. Giọng sẽ phát ngay khi nhân vật bắt đầu nói."
            : "Đang phát bản giọng và chuyển động đã duyệt cho chiến dịch.",
    );

    const presenterPreview = presenterPreviewRef.current;
    const presenterContinuation = presenterContinuationRef.current;
    const continuationStart =
      campaign.presenterContinuationStartSeconds ??
      campaign.presenterHoldTimeSeconds ??
      Number.POSITIVE_INFINITY;
    let presenterSwitchTimer: number | undefined;
    let syncPresenterAfterMetadata: (() => void) | undefined;
    let syncContinuationAfterMetadata: (() => void) | undefined;

    if (providerPlayback) {
      presenterPreview?.pause();
      presenterContinuation?.pause();
      setPresenterContinuationActive(false);
    } else {
      const activateContinuation = (offsetSeconds = 0) => {
        if (!presenterContinuation || runIDRef.current !== runID) return;
        presenterPreview?.pause();
        if (presenterPreview && Number.isFinite(continuationStart)) {
          const lastPreviewFrame = Math.max(0, presenterPreview.duration - 0.04);
          presenterPreview.currentTime = Math.min(continuationStart, lastPreviewFrame);
        }
        const playContinuation = () => {
          const lastContinuationFrame = Math.max(0, presenterContinuation.duration - 0.04);
          presenterContinuation.currentTime = Math.min(
            Math.max(0, offsetSeconds),
            lastContinuationFrame,
          );
          setPresenterContinuationActive(true);
          if (offsetSeconds < lastContinuationFrame) {
            void presenterContinuation.play().catch(() => {
              setPlaybackNotice("Hãy chọn Tiếp tục đoạn này để phát chuyển động nhân vật.");
            });
          } else {
            presenterContinuation.pause();
          }
        };
        if (presenterContinuation.readyState >= 1) playContinuation();
        else {
          syncContinuationAfterMetadata = playContinuation;
          presenterContinuation.addEventListener("loadedmetadata", playContinuation, {
            once: true,
          });
        }
      };

      if (presenterPreview) {
        syncPresenterAfterMetadata = () => {
          const lastFrame = Math.max(0, presenterPreview.duration - 0.04);
          const previewEnd = Math.min(continuationStart, lastFrame);
          const targetTime = Math.min(elapsedBeforeCue, previewEnd);
          presenterPreview.currentTime = targetTime;
          if (elapsedBeforeCue < previewEnd) {
            setPresenterContinuationActive(false);
            presenterContinuation?.pause();
            if (presenterContinuation) presenterContinuation.currentTime = 0;
            void presenterPreview.play().catch(() => {
              setPlaybackNotice("Hãy chọn Tiếp tục đoạn này để phát chuyển động nhân vật.");
            });
          } else if (campaign.presenterContinuationVideo) {
            activateContinuation(elapsedBeforeCue - continuationStart);
          } else {
            presenterPreview.pause();
          }
        };
        if (presenterPreview.readyState >= 1) syncPresenterAfterMetadata();
        else
          presenterPreview.addEventListener("loadedmetadata", syncPresenterAfterMetadata, {
            once: true,
          });
      }

      const secondsUntilContinuation = continuationStart - elapsedBeforeCue;
      if (
        campaign.presenterContinuationVideo &&
        secondsUntilContinuation > 0 &&
        secondsUntilContinuation < currentCue.durationSeconds
      ) {
        presenterSwitchTimer = window.setTimeout(
          () => activateContinuation(0),
          secondsUntilContinuation * 1000,
        );
      }
    }

    if (currentCue.startsShowcase) {
      const video = showcaseRef.current;
      setShowcaseActive(true);
      if (video) {
        video.currentTime = 0;
        void video.play().catch(() => {
          setPlaybackNotice("Hãy chọn phát video trên màn hình xem trước.");
        });
      }
    }

    const progressTimer = window.setInterval(() => {
      const elapsed = (performance.now() - startedAt) / 1000;
      setCueElapsed(Math.min(currentCue.durationSeconds, elapsed));
    }, 250);

    let cueTimer: number | undefined;
    let speechStartTimer: number | undefined;
    let utterance: SpeechSynthesisUtterance | undefined;
    let previewAudio: HTMLAudioElement | undefined;

    const finishCue = () => {
      if (runIDRef.current !== runID) return;
      if (currentCueIndex < campaign.cues.length - 1) {
        setCurrentCueIndex((index) => index + 1);
        setCueEpoch((epoch) => epoch + 1);
        return;
      }
      setCueElapsed(currentCue.durationSeconds);
      setPlaybackState("complete");
      setOnAirArmed(false);
      setConfirmOnAir(false);
      setPlaybackNotice("Đã hoàn tất kịch bản. Sân khấu đã trở về nhân vật chính diện.");
      setShowcaseActive(false);
    };

    if (providerPlayback) {
      const startProviderNarration = () => {
        if (runIDRef.current !== runID) return;
        setPlaybackNotice("LiveAvatar đang đọc kịch bản bằng giọng đã cấu hình.");
        Promise.resolve(onNarrate(currentCue.narration)).catch(() => {
          if (runIDRef.current === runID) {
            setPlaybackNotice("Không thể gửi đoạn thoại. Hãy kiểm tra lại phiên avatar.");
            setPlaybackState("paused");
          }
        });
      };
      if (leadInRemaining > 0) {
        speechStartTimer = window.setTimeout(startProviderNarration, leadInRemaining * 1000);
      } else {
        startProviderNarration();
      }
      cueTimer = window.setTimeout(finishCue, currentCue.durationSeconds * 1000);
    } else if (campaign.presenterAudioFromVideo) {
      cueTimer = window.setTimeout(finishCue, currentCue.durationSeconds * 1000);
    } else if (campaign.previewAudio || currentCue.voiceAudio) {
      const usesCampaignAudio = Boolean(campaign.previewAudio);
      previewAudio = new Audio(campaign.previewAudio || currentCue.voiceAudio);
      previewAudio.preload = "auto";
      previewAudio.volume = 0.96;
      previewAudio.onended = finishCue;
      previewAudio.onerror = () => {
        if (runIDRef.current === runID) {
          setPlaybackNotice("Không thể tải giọng đọc cục bộ. Hãy tải lại trang rồi thử lại.");
          setPlaybackState("paused");
        }
      };
      previewAudioRef.current = previewAudio;
      if (usesCampaignAudio) {
        cueTimer = window.setTimeout(finishCue, currentCue.durationSeconds * 1000);
      }
      const startPreviewAudio = () => {
        if (!previewAudio || runIDRef.current !== runID) return;
        if (usesCampaignAudio) {
          const lastAudioFrame = Math.max(0, previewAudio.duration - 0.04);
          const audioOffset = Math.max(0, elapsedBeforeCue - previewLeadIn);
          previewAudio.currentTime = Math.min(audioOffset, lastAudioFrame);
        }
        const playPreviewAudio = () => {
          if (!previewAudio || runIDRef.current !== runID) return;
          setPlaybackNotice("Đang phát bản giọng và chuyển động đã duyệt cho chiến dịch.");
          void previewAudio.play().catch(() => {
            if (runIDRef.current === runID) {
              setPlaybackNotice(
                "Trình duyệt đang chặn âm thanh. Hãy nhấn Tiếp tục đoạn này để cho phép phát.",
              );
              setPlaybackState("paused");
            }
          });
        };
        const elapsedSinceCueStart = (performance.now() - startedAt) / 1000;
        const remainingDelay = Math.max(0, leadInRemaining - elapsedSinceCueStart);
        if (remainingDelay > 0) {
          speechStartTimer = window.setTimeout(playPreviewAudio, remainingDelay * 1000);
        } else {
          playPreviewAudio();
        }
      };
      if (previewAudio.readyState >= 1) startPreviewAudio();
      else previewAudio.addEventListener("loadedmetadata", startPreviewAudio, { once: true });
    } else if ("speechSynthesis" in window && "SpeechSynthesisUtterance" in window) {
      window.speechSynthesis.cancel();
      utterance = new SpeechSynthesisUtterance(currentCue.narration);
      utterance.lang = "vi-VN";
      utterance.rate = 0.96;
      utterance.pitch = 1;
      const vietnameseVoice = window.speechSynthesis
        .getVoices()
        .find((voice) => voice.lang.toLowerCase().startsWith("vi"));
      if (vietnameseVoice) utterance.voice = vietnameseVoice;
      utterance.onend = finishCue;
      utterance.onerror = () => {
        if (runIDRef.current === runID) {
          setPlaybackNotice(
            "Thiết bị chưa phát được giọng đọc. Bạn vẫn có thể xem bố cục và video.",
          );
          setPlaybackState("paused");
        }
      };
      window.speechSynthesis.speak(utterance);
    } else {
      setPlaybackNotice(
        "Trình duyệt chưa hỗ trợ giọng đọc xem trước. Hãy kết nối LiveAvatar để phát giọng thật.",
      );
      setPlaybackState("paused");
    }

    return () => {
      runIDRef.current += 1;
      window.clearInterval(progressTimer);
      if (cueTimer) window.clearTimeout(cueTimer);
      if (speechStartTimer) window.clearTimeout(speechStartTimer);
      if (presenterSwitchTimer) window.clearTimeout(presenterSwitchTimer);
      presenterPreview?.pause();
      presenterContinuation?.pause();
      if (presenterPreview && syncPresenterAfterMetadata) {
        presenterPreview.removeEventListener("loadedmetadata", syncPresenterAfterMetadata);
      }
      if (presenterContinuation && syncContinuationAfterMetadata) {
        presenterContinuation.removeEventListener("loadedmetadata", syncContinuationAfterMetadata);
      }
      if (previewAudio) {
        previewAudio.onloadedmetadata = null;
        previewAudio.onended = null;
        previewAudio.onerror = null;
        previewAudio.pause();
        previewAudio.currentTime = 0;
        if (previewAudioRef.current === previewAudio) previewAudioRef.current = null;
      }
      if (utterance && "speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, [
    campaign.cues,
    campaign.presenterAudioFromVideo,
    campaign.presenterContinuationStartSeconds,
    campaign.presenterContinuationVideo,
    campaign.presenterHoldTimeSeconds,
    campaign.previewAudio,
    campaign.previewLeadInSeconds,
    campaign.showcaseEndSeconds,
    campaign.showcaseStartSeconds,
    cueEpoch,
    currentCue,
    currentCueIndex,
    elapsedBeforeCue,
    onNarrate,
    playbackState,
    providerPlayback,
    totalDuration,
    useMasterPreview,
  ]);

  useEffect(
    () => () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      previewAudioRef.current?.pause();
      previewAudioRef.current = null;
      presenterPreviewRef.current?.pause();
      presenterContinuationRef.current?.pause();
      masterPreviewRef.current?.pause();
    },
    [],
  );

  useEffect(() => {
    if (!confirmOnAir) return;
    const confirmationTimer = window.setTimeout(() => setConfirmOnAir(false), 6000);
    return () => window.clearTimeout(confirmationTimer);
  }, [confirmOnAir]);

  useEffect(() => {
    if (!requiresOnAirConfirmation) {
      setConfirmOnAir(false);
      setOnAirArmed(false);
      return;
    }
    if (playbackState === "playing" && !onAirArmed) {
      runIDRef.current += 1;
      setPlaybackState("paused");
      showcaseRef.current?.pause();
      presenterPreviewRef.current?.pause();
      presenterContinuationRef.current?.pause();
      void Promise.resolve(onInterrupt());
      setPlaybackNotice("Phiên đã lên sóng. Hãy xác nhận trước khi tiếp tục phát kịch bản.");
    }
  }, [onAirArmed, onInterrupt, playbackState, requiresOnAirConfirmation]);

  function authorizeOnAirPlayback() {
    if (!requiresOnAirConfirmation || onAirArmed) return true;
    if (!confirmOnAir) {
      setConfirmOnAir(true);
      setPlaybackNotice(
        "Nhấn xác nhận trong 6 giây để phát giọng và kịch bản lên phiên livestream thật.",
      );
      return false;
    }
    setConfirmOnAir(false);
    setOnAirArmed(true);
    return true;
  }

  function startCampaign() {
    if (!authorizeOnAirPlayback()) return;
    setCurrentCueIndex(0);
    setCueEpoch((epoch) => epoch + 1);
    setPlaybackState("playing");
    setShowcaseActive(false);
    if (masterPreviewRef.current) masterPreviewRef.current.currentTime = 0;
  }

  function playCue(index: number) {
    if (onAirConfirmationPending) return;
    const nextCue = campaign.cues[index];
    if (!nextCue.startsShowcase && showcaseRef.current) {
      showcaseRef.current.pause();
      showcaseRef.current.currentTime = 0;
      setShowcaseActive(false);
    }
    setCurrentCueIndex(index);
    setCueEpoch((epoch) => epoch + 1);
    setPlaybackState("playing");
  }

  function pauseCampaign() {
    runIDRef.current += 1;
    setPlaybackState("paused");
    showcaseRef.current?.pause();
    masterPreviewRef.current?.pause();
    presenterPreviewRef.current?.pause();
    presenterContinuationRef.current?.pause();
    previewAudioRef.current?.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    if (providerPlayback) void Promise.resolve(onInterrupt());
    setPlaybackNotice("Đã tạm dừng. Khi tiếp tục, đoạn hiện tại sẽ được đọc lại từ đầu.");
  }

  function resumeCampaign() {
    if (!authorizeOnAirPlayback()) return;
    if (showcaseActive) void showcaseRef.current?.play();
    if (useMasterPreview) void masterPreviewRef.current?.play();
    setCueEpoch((epoch) => epoch + 1);
    setPlaybackState("playing");
  }

  function stopCampaign() {
    runIDRef.current += 1;
    setPlaybackState("idle");
    setCurrentCueIndex(0);
    setCueElapsed(0);
    setShowcaseActive(false);
    setOnAirArmed(false);
    setConfirmOnAir(false);
    if (showcaseRef.current) {
      showcaseRef.current.pause();
      showcaseRef.current.currentTime = 0;
    }
    if (masterPreviewRef.current) {
      masterPreviewRef.current.pause();
      masterPreviewRef.current.currentTime = 0;
    }
    if (presenterPreviewRef.current) {
      presenterPreviewRef.current.pause();
      presenterPreviewRef.current.currentTime = 0;
    }
    if (presenterContinuationRef.current) {
      presenterContinuationRef.current.pause();
      presenterContinuationRef.current.currentTime = 0;
    }
    setPresenterContinuationActive(false);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    if (providerPlayback) void Promise.resolve(onInterrupt());
    setPlaybackNotice("Đã dừng bản chạy thử. Bạn có thể bắt đầu lại từ đầu.");
  }

  function openFullscreen() {
    if (stageRef.current && document.fullscreenEnabled) {
      void stageRef.current.requestFullscreen();
    }
  }

  async function startRecordingFromBeginning() {
    const video = masterPreviewRef.current;
    if (!video || recorder.state === "recording") return;
    video.currentTime = 0;
    const started = await recorder.start(video);
    if (!started) return;
    setCurrentCueIndex(0);
    setCueEpoch((epoch) => epoch + 1);
    setPlaybackState("playing");
    setShowcaseActive(false);
  }

  function downloadMasterVideo() {
    if (!campaign.masterPreviewVideo) return;
    const link = document.createElement("a");
    link.href = campaign.masterPreviewVideo;
    link.download = "LIVENTO-Vinh-Tien-Green-Paradise-Hai-Nguoi-Dan-AI.mp4";
    link.click();
  }

  return (
    <div className="campaign-broadcast-shell">
      <section
        ref={stageRef}
        className={`campaign-broadcast-stage ${showcaseActive ? "is-showcase" : "is-presenter"} ${isSpeaking ? "is-speaking" : ""}`}
        aria-label={`Sân khấu ${campaign.projectName}`}
      >
        {useMasterPreview ? (
          <video
            ref={masterPreviewRef}
            className="campaign-master-preview"
            src={campaign.masterPreviewVideo}
            playsInline
            preload="auto"
            onEnded={() => {
              if (recorder.state === "recording") recorder.stop();
            }}
            aria-label="Bản dựng Vịnh Tiên với Thanh Bình và Trúc Ly"
          />
        ) : (
          <>
            <img
              className="campaign-stage-background"
              src={campaign.backgroundImage}
              alt="Phối cảnh Vinhomes Green Paradise"
            />
            <div className="campaign-stage-shade" />

            <video
              ref={showcaseRef}
              className="campaign-showcase-video"
              src={campaign.showcaseVideo}
              playsInline
              muted
              preload="metadata"
              onEnded={() => setShowcaseActive(false)}
              aria-label="Video giới thiệu dự án Vịnh Tiên"
            />

            <div
              className={
                liveKit.sourceCount > 1
                  ? "campaign-presenter-frame has-multiple-sources"
                  : "campaign-presenter-frame"
              }
            >
              <PresenterPuppet
                src={campaign.presenterImage}
                alt={`Người dẫn AI đại diện cho ${campaign.distributor}`}
                hidden={
                  Boolean(campaign.presenterVideo || campaign.presenterContinuationVideo) ||
                  liveKit.state === "connected"
                }
              />
              {campaign.presenterVideo && (
                <video
                  ref={presenterPreviewRef}
                  className={
                    liveKit.state === "connected" || presenterContinuationActive
                      ? "campaign-presenter-recorded"
                      : "campaign-presenter-recorded is-visible"
                  }
                  src={campaign.presenterVideo}
                  playsInline
                  muted={providerPlayback || !campaign.presenterAudioFromVideo}
                  preload="auto"
                  poster={campaign.presenterImage}
                  onEnded={(event) => {
                    const video = event.currentTarget;
                    const lastFrame = Math.max(0, video.duration - 0.04);
                    video.currentTime = Math.min(
                      campaign.presenterHoldTimeSeconds ?? lastFrame,
                      lastFrame,
                    );
                    video.pause();
                  }}
                  aria-label={`Bản chuyển động Người dẫn AI đại diện cho ${campaign.distributor}`}
                />
              )}
              {campaign.presenterContinuationVideo && (
                <video
                  ref={presenterContinuationRef}
                  className={
                    liveKit.state !== "connected" && presenterContinuationActive
                      ? "campaign-presenter-recorded campaign-presenter-continuation is-visible"
                      : "campaign-presenter-recorded campaign-presenter-continuation"
                  }
                  src={campaign.presenterContinuationVideo}
                  playsInline
                  muted
                  preload="auto"
                  onEnded={(event) => {
                    const video = event.currentTarget;
                    video.currentTime = Math.max(0, video.duration - 0.04);
                    video.pause();
                  }}
                  aria-label={`Phần chuyển động Người dẫn AI nối tiếp đại diện cho ${campaign.distributor}`}
                />
              )}
              {liveKit.sourceCount > 0 && (
                <video
                  ref={liveKit.videoRef}
                  className={
                    liveKit.state === "connected"
                      ? "campaign-presenter-live is-visible"
                      : "campaign-presenter-live"
                  }
                  autoPlay
                  playsInline
                  muted={!liveKit.audioEnabled}
                />
              )}
              <div
                ref={liveKit.secondaryVideoMountRef}
                className="campaign-presenter-secondary-mount"
              />
            </div>
          </>
        )}

        <div ref={liveKit.audioMountRef} className="livekit-audio-mount" aria-hidden="true" />

        <header className="campaign-stage-header">
          <div>
            <StatusPill label={stageStatus} tone={onAir ? "good" : "info"} />
            <span>{campaign.projectName}</span>
          </div>
          <button
            type="button"
            className="icon-action"
            onClick={openFullscreen}
            aria-label="Mở toàn màn hình"
          >
            <Maximize2 size={18} />
          </button>
        </header>

        <span className="sr-only" aria-live="polite">
          Đang phát đoạn {currentCue.title}
        </span>

        <footer className="campaign-stage-footer">
          <div
            className="campaign-stage-progress"
            role="progressbar"
            aria-label="Tiến độ kịch bản"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(overallProgress)}
          >
            <span style={{ transform: `scaleX(${overallProgress / 100})` }} />
          </div>
          <div>
            <span>{playbackNotice}</span>
            <strong>Hotline {campaign.hotline}</strong>
          </div>
        </footer>
      </section>

      <section className="campaign-run-sheet" aria-label="Điều khiển kịch bản Vịnh Tiên">
        <header>
          <div>
            <span>Kịch bản chiến dịch</span>
            <h3>{campaign.campaignTitle}</h3>
            <p>
              {campaign.estimatedDuration} · {campaign.language} · Nhân vật chuyển động xuyên suốt ·
              Video dự án 1 phút 27 giây
            </p>
          </div>
          <div className="campaign-run-actions">
            {playbackState === "idle" || playbackState === "complete" ? (
              <ActionButton
                icon={playbackState === "complete" ? RotateCcw : Play}
                label={
                  onAirConfirmationPending
                    ? confirmOnAir
                      ? "Xác nhận phát lên sóng"
                      : "Phát kịch bản lên sóng"
                    : playbackState === "complete"
                      ? "Chạy lại từ đầu"
                      : "Chạy thử toàn bộ"
                }
                onClick={startCampaign}
                disabled={!canOperate}
                compact
              />
            ) : playbackState === "paused" ? (
              <ActionButton
                icon={Play}
                label={
                  onAirConfirmationPending
                    ? confirmOnAir
                      ? "Xác nhận phát lên sóng"
                      : "Phát kịch bản lên sóng"
                    : "Tiếp tục đoạn này"
                }
                onClick={resumeCampaign}
                disabled={!canOperate}
                compact
              />
            ) : (
              <ActionButton
                icon={Pause}
                label="Tạm dừng"
                onClick={pauseCampaign}
                disabled={!canOperate}
                variant="secondary"
                compact
              />
            )}
            <ActionButton
              icon={CircleStop}
              label="Dừng chạy thử"
              onClick={stopCampaign}
              disabled={!canOperate || playbackState === "idle"}
              variant="danger"
              compact
            />
            {media && (
              <ActionButton
                icon={liveKit.audioEnabled ? Volume2 : VolumeX}
                label={liveKit.audioEnabled ? "Âm thanh đang bật" : "Bật âm thanh avatar"}
                onClick={() => void liveKit.toggleAudio()}
                disabled={liveKit.state !== "connected"}
                variant="secondary"
                compact
              />
            )}
          </div>
        </header>

        {onAirConfirmationPending && (
          <p className="campaign-on-air-warning" role="status">
            Phiên livestream thật đang hoạt động. LIVENTO cần bạn xác nhận hai bước trước khi phát
            giọng hoặc kịch bản ra ngoài.
          </p>
        )}

        {useMasterPreview && (
          <div className="campaign-recorder-bar" aria-label="Ghi và xuất video chiến dịch">
            <div className="campaign-recorder-copy">
              <span>
                {recorder.state === "recording" ? "Đang ghi phiên" : "Bản video dùng lại"}
              </span>
              <strong>
                {recorder.state === "recording"
                  ? `Thời gian đã ghi ${formatElapsedTime(recorder.elapsedSeconds)}`
                  : recorder.state === "ready"
                    ? "Bản ghi đã sẵn sàng để tải xuống"
                    : "Ghi một lượt phát hoặc tải ngay bản dựng hoàn chỉnh"}
              </strong>
              {recorder.errorMessage && <small role="alert">{recorder.errorMessage}</small>}
            </div>
            <div className="campaign-recorder-actions">
              <button
                type="button"
                className={loopPreview ? "campaign-loop-toggle is-active" : "campaign-loop-toggle"}
                aria-pressed={loopPreview}
                onClick={() => setLoopPreview((current) => !current)}
              >
                <Repeat2 size={16} />
                Phát lặp liên tục
              </button>
              {recorder.state === "recording" ? (
                <ActionButton
                  icon={CircleStop}
                  label="Dừng ghi"
                  onClick={recorder.stop}
                  variant="danger"
                  compact
                />
              ) : (
                <ActionButton
                  icon={Radio}
                  label="Ghi lại từ đầu"
                  onClick={() => void startRecordingFromBeginning()}
                  compact
                />
              )}
              {recorder.recordingURL && (
                <ActionButton
                  icon={Download}
                  label="Xuất bản ghi WebM"
                  onClick={() =>
                    recorder.download("LIVENTO-Vinh-Tien-Hai-Nguoi-Dan-AI-ban-ghi.webm")
                  }
                  variant="secondary"
                  compact
                />
              )}
              <ActionButton
                icon={Download}
                label="Tải bản dựng MP4"
                onClick={downloadMasterVideo}
                variant="secondary"
                compact
              />
            </div>
          </div>
        )}

        <ol className="campaign-cue-list">
          {campaign.cues.map((cue, index) => (
            <li
              key={cue.id}
              className={
                index === currentCueIndex
                  ? "is-current"
                  : index < currentCueIndex
                    ? "is-complete"
                    : ""
              }
            >
              <button
                type="button"
                onClick={() => playCue(index)}
                disabled={!canOperate || onAirConfirmationPending}
              >
                <span>{cue.timecode}</span>
                <strong>{cue.title}</strong>
                <small>
                  {cue.startsShowcase
                    ? "Bắt đầu video dự án"
                    : `${Math.round(cue.durationSeconds)} giây`}
                </small>
              </button>
            </li>
          ))}
        </ol>

        {!providerPlayback && (
          <p className="campaign-preview-note">
            Thanh Bình và Trúc Ly đối thoại bằng giọng gốc để giữ đúng khẩu hình. Nhạc nền không lời
            tự hạ khi có lời thoại; bản MP4 có thể tải ngay hoặc phát lặp liên tục.
          </p>
        )}
      </section>
    </div>
  );
}
