import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "../../api";
import { isFinalPostStatus } from "./posting-rules";
import type { TikTokPostStatus, TikTokVideoPost } from "./types";

type Attempt = {
  phase: "sending" | "uncertain" | "accepted";
  publishID: string;
  requestID?: string;
};
function restoreAttempt(key: string): Attempt | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(key) || "null") as Attempt | null;
    if (
      !value ||
      !["sending", "uncertain", "accepted"].includes(value.phase) ||
      typeof value.publishID !== "string"
    )
      return null;
    return {
      phase: value.phase === "sending" ? "uncertain" : value.phase,
      publishID: value.publishID,
      requestID: typeof value.requestID === "string" ? value.requestID : undefined,
    };
  } catch {
    return null;
  }
}

export function useTikTokPublishing(tenantID: string, connectionID: string, canOperate: boolean) {
  // Keep only a provider receipt in this tab. Never persist a video URL or provider credential.
  const key = `livento.tiktok.publish.${encodeURIComponent(tenantID)}.${encodeURIComponent(connectionID)}`;
  const [attempt, setAttempt] = useState<Attempt | null>(() => restoreAttempt(key));
  const [status, setStatus] = useState<TikTokPostStatus | null>(null);
  const [error, setError] = useState("");
  const [polling, setPolling] = useState(false);
  const [pollVersion, setPollVersion] = useState(0);
  const lock = useRef(attempt !== null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const remember = useCallback(
    (value: Attempt | null) => {
      try {
        if (value) window.sessionStorage.setItem(key, JSON.stringify(value));
        else window.sessionStorage.removeItem(key);
      } catch {
        /* Tab storage is optional. */
      }
      if (alive.current) setAttempt(value);
    },
    [key],
  );

  useEffect(() => {
    if (!canOperate || !attempt?.publishID) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let count = 0;
    setPolling(true);
    setError("");
    const poll = async () => {
      try {
        const result = await api.getTikTokPostStatus(tenantID, connectionID, attempt.publishID);
        if (!active) return;
        setStatus(result);
        count += 1;
        if (isFinalPostStatus(result.status)) {
          setPolling(false);
          return;
        }
        if (count >= 30) {
          setPolling(false);
          setError("TikTok vẫn đang xử lý. Bạn có thể kiểm tra lại trạng thái sau.");
          return;
        }
        timer = setTimeout(() => void poll(), Math.min(5000 + count * 2000, 30000));
      } catch {
        if (active) {
          setPolling(false);
          setError(
            "Chưa tải được trạng thái từ TikTok. Kiểm tra lại trạng thái để tránh gửi trùng video.",
          );
        }
      }
    };
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tenantID, connectionID, attempt?.publishID, canOperate, pollVersion]);

  useEffect(() => {
    if (attempt?.phase !== "uncertain" || !attempt.requestID) return;
    let active = true;
    let count = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function recover() {
      if (!active) return;
      if (!document.hidden) {
        try {
          const page = await api.getTikTokPublications(tenantID, connectionID);
          const saved = page.items.find((item) => item.request_id === attempt?.requestID);
          if (active && saved?.publish_id) {
            remember({
              phase: "accepted",
              publishID: saved.publish_id,
              requestID: saved.request_id,
            });
            setError("");
            return;
          }
        } catch {
          /* Keep the uncertain receipt; never resend init to recover it. */
        }
        count += 1;
      }
      if (active && count < 12) timer = setTimeout(() => void recover(), 10000);
    }
    void recover();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tenantID, connectionID, attempt?.phase, attempt?.requestID, remember]);

  async function submit(body: TikTokVideoPost) {
    if (!canOperate || lock.current) return;
    lock.current = true;
    setError("");
    const requestID = crypto.randomUUID();
    remember({ phase: "sending", publishID: "", requestID });
    try {
      const result = await api.createTikTokVideoPost(tenantID, connectionID, {
        ...body,
        request_id: requestID,
      });
      if (!result.publish_id) throw new Error("Missing provider receipt");
      remember({ phase: "accepted", publishID: result.publish_id, requestID });
    } catch (reason) {
      const rejected =
        reason instanceof ApiError &&
        [
          "VALIDATION_ERROR",
          "NOT_FOUND",
          "FORBIDDEN",
          "TIKTOK_NOT_CONFIGURED",
          "CREDENTIAL_ENCRYPTION_NOT_CONFIGURED",
          "TOKEN_EXPIRED",
          "SESSION_EXPIRED",
        ].includes(reason.code);
      if (rejected) {
        lock.current = false;
        remember(null);
      } else remember({ phase: "uncertain", publishID: "", requestID });
      if (alive.current)
        setError(
          rejected
            ? "Chưa thể gửi video. Hãy kiểm tra lại kết nối, quyền và lựa chọn của tài khoản."
            : "Kết nối gián đoạn nên chưa xác định TikTok đã nhận video hay chưa. Hãy kiểm tra tài khoản TikTok trước khi gửi lại.",
        );
    }
  }

  function reset() {
    if (attempt?.phase === "sending") return;
    if (
      attempt?.phase === "uncertain" &&
      !window.confirm(
        "Hãy kiểm tra bài đăng trên TikTok trước. Soạn lại khi yêu cầu cũ đã được nhận có thể tạo bài đăng trùng. Bạn đã kiểm tra và muốn tiếp tục?",
      )
    )
      return;
    lock.current = false;
    remember(null);
    setStatus(null);
    setError("");
  }
  return {
    attempt,
    status,
    error,
    polling,
    submit,
    reset,
    checkStatus: () => setPollVersion((value) => value + 1),
  };
}
