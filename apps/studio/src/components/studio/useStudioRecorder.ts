import { useCallback, useEffect, useRef, useState } from "react";

type RecorderState = "idle" | "recording" | "ready" | "error";

type CapturableVideo = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

function supportedMimeType() {
  const candidates = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) ?? "";
}

export function useStudioRecorder() {
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingURLRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const [state, setState] = useState<RecorderState>("idle");
  const [recordingURL, setRecordingURL] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");

  const releaseRecordingURL = useCallback(() => {
    if (recordingURLRef.current) URL.revokeObjectURL(recordingURLRef.current);
    recordingURLRef.current = null;
    setRecordingURL(null);
  }, []);

  const stop = useCallback(() => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }, []);

  const start = useCallback(
    async (source: HTMLVideoElement) => {
      if (!("MediaRecorder" in window)) {
        setState("error");
        setErrorMessage(
          "Trình duyệt này chưa hỗ trợ ghi video. Hãy dùng Google Chrome phiên bản mới nhất.",
        );
        return false;
      }

      releaseRecordingURL();
      setErrorMessage("");
      setElapsedSeconds(0);
      chunksRef.current = [];

      try {
        const capturableSource = source as CapturableVideo;
        const capture = capturableSource.captureStream ?? capturableSource.mozCaptureStream;
        const stream = capture
          ? capture.call(capturableSource)
          : await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        const mimeType = supportedMimeType();
        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        const startedAt = performance.now();

        streamRef.current = stream;
        recorderRef.current = recorder;
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunksRef.current.push(event.data);
        };
        recorder.onerror = () => {
          setState("error");
          setErrorMessage("Không thể hoàn tất bản ghi. Hãy tải lại Studio rồi thử lại.");
        };
        recorder.onstop = () => {
          if (timerRef.current) window.clearInterval(timerRef.current);
          timerRef.current = null;
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "video/webm" });
          const url = URL.createObjectURL(blob);
          recordingURLRef.current = url;
          setRecordingURL(url);
          setState("ready");
          stream.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
          recorderRef.current = null;
        };

        recorder.start(1000);
        setState("recording");
        timerRef.current = window.setInterval(() => {
          setElapsedSeconds(Math.floor((performance.now() - startedAt) / 1000));
        }, 500);
        return true;
      } catch {
        setState("error");
        setErrorMessage("Bạn chưa cho phép ghi màn hình và âm thanh. Hãy cho phép rồi thử lại.");
        return false;
      }
    },
    [releaseRecordingURL],
  );

  const download = useCallback((fileName: string) => {
    if (!recordingURLRef.current) return;
    const link = document.createElement("a");
    link.href = recordingURLRef.current;
    link.download = fileName;
    link.click();
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (recordingURLRef.current) URL.revokeObjectURL(recordingURLRef.current);
    },
    [],
  );

  return {
    state,
    recordingURL,
    elapsedSeconds,
    errorMessage,
    start,
    stop,
    download,
  };
}
