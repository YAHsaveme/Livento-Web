import { useCallback, useEffect, useRef, useState } from "react";

type RecognitionState = "idle" | "listening";

type RecognitionResultLike = {
  isFinal: boolean;
  0?: { transcript?: string };
};

type RecognitionEventLike = Event & {
  resultIndex: number;
  results: ArrayLike<RecognitionResultLike>;
};

type RecognitionErrorEventLike = Event & {
  error?: string;
};

type BrowserSpeechRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: RecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

function recognitionConstructor() {
  if (typeof window === "undefined") return undefined;
  const speechWindow = window as typeof window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
}

function errorMessage(code?: string) {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Trình duyệt chưa được phép dùng micro. Hãy cấp quyền rồi thử lại.";
    case "audio-capture":
      return "Không tìm thấy micro đang hoạt động.";
    case "no-speech":
      return "Chưa nghe rõ câu lệnh. Hãy nói ngắn và thử lại.";
    case "network":
      return "Dịch vụ nhận dạng giọng nói đang mất kết nối.";
    default:
      return "Chưa thể nhận dạng câu lệnh. Hãy thử lại.";
  }
}

export function useStudioVoiceControl(onTranscript: (transcript: string) => void) {
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const transcriptHandlerRef = useRef(onTranscript);
  const receivedResultRef = useRef(false);
  const [state, setState] = useState<RecognitionState>("idle");
  const [error, setError] = useState("");
  const supported = Boolean(recognitionConstructor());

  useEffect(() => {
    transcriptHandlerRef.current = onTranscript;
  }, [onTranscript]);

  const stop = useCallback(() => {
    receivedResultRef.current = true;
    recognitionRef.current?.stop();
    setState("idle");
  }, []);

  const start = useCallback(() => {
    const Recognition = recognitionConstructor();
    if (!Recognition || recognitionRef.current) return;

    setError("");
    receivedResultRef.current = false;
    const recognition = new Recognition();
    recognition.lang = "vi-VN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => setState("listening");
    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result?.isFinal) transcript += result[0]?.transcript || "";
      }
      if (!transcript.trim()) return;
      receivedResultRef.current = true;
      transcriptHandlerRef.current(transcript.trim());
    };
    recognition.onerror = (event) => {
      setError(errorMessage(event.error));
      setState("idle");
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setState("idle");
      if (!receivedResultRef.current)
        setError((current) => current || "Chưa nghe rõ câu lệnh. Hãy thử lại.");
    };
    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setError("Micro đang bận. Hãy chờ một chút rồi thử lại.");
      setState("idle");
    }
  }, []);

  useEffect(
    () => () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    },
    [],
  );

  return { supported, state, error, start, stop };
}
