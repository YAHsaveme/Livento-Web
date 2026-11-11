import type { LiventoApi } from "../api";
import type { RealtimeConnectionState, RealtimeEvent } from "../types";

const retryFloorMs = 1_500;
const retryCeilingMs = 15_000;

export interface RealtimeSubscriptionOptions {
  tenantID: string;
  sessionID: string;
  eventTypes?: string[];
  onEvent: (event: RealtimeEvent) => void;
  // The gateway's `replay.gap` frame (it carries no event_type): events were lost, re-read state.
  onGap?: () => void;
  onState: (state: RealtimeConnectionState, detail?: string) => void;
}

export interface RealtimeSubscription {
  close: () => void;
}

interface SSEFrame {
  event?: string;
  id?: string;
  data?: string;
  retry?: number;
}

export function subscribeToLiventoRealtime(
  api: LiventoApi,
  options: RealtimeSubscriptionOptions,
): RealtimeSubscription {
  const controller = new AbortController();
  void runSubscriptionLoop(api, options, controller.signal);
  return { close: () => controller.abort() };
}

async function runSubscriptionLoop(
  api: LiventoApi,
  options: RealtimeSubscriptionOptions,
  signal: AbortSignal,
) {
  let retryMs = retryFloorMs;
  let firstAttempt = true;

  while (!signal.aborted) {
    options.onState(firstAttempt ? "connecting" : "reconnecting");
    firstAttempt = false;
    try {
      retryMs = await consumeStream(api, options, signal, retryMs);
      if (!signal.aborted) {
        options.onState("reconnecting", "Kết nối realtime đã đóng; LIVENTO đang nối lại.");
      }
    } catch (error) {
      if (signal.aborted) break;
      const detail = error instanceof Error ? error.message : "Không thể đọc luồng realtime.";
      options.onState("error", detail);
      retryMs = Math.min(Math.max(retryMs * 2, retryFloorMs), retryCeilingMs);
    }

    try {
      await abortableDelay(retryMs, signal);
    } catch {
      break;
    }
  }

  options.onState("closed");
}

async function consumeStream(
  api: LiventoApi,
  options: RealtimeSubscriptionOptions,
  signal: AbortSignal,
  retryMs: number,
): Promise<number> {
  const storageKey = lastEventStorageKey(options.tenantID, options.sessionID);
  const lastEventID = window.sessionStorage.getItem(storageKey) || "";
  const query = new URLSearchParams({
    replay: "true",
    include_tenant_events: "false",
  });
  if (lastEventID) query.set("last_event_id", lastEventID);
  if (options.eventTypes?.length) query.set("event_types", options.eventTypes.join(","));

  const headers: Record<string, string> = {
    Accept: "text/event-stream",
    "Cache-Control": "no-cache",
    "X-Livento-Client": "web",
  };
  if (api.token) headers.Authorization = `Bearer ${api.token}`;
  if (lastEventID) headers["Last-Event-ID"] = lastEventID;

  let response = await fetch(
    `${api.baseURL}/realtime/workspaces/${encodeURIComponent(options.tenantID)}/streams/${encodeURIComponent(options.sessionID)}/events?${query}`,
    {
      method: "GET",
      credentials: "include",
      headers,
      signal,
    },
  );

  if (response.status === 401 && (await api.refreshSession())) {
    if (api.token) headers.Authorization = `Bearer ${api.token}`;
    response = await fetch(
      `${api.baseURL}/realtime/workspaces/${encodeURIComponent(options.tenantID)}/streams/${encodeURIComponent(options.sessionID)}/events?${query}`,
      { method: "GET", credentials: "include", headers, signal },
    );
  }

  if (!response.ok) {
    throw new Error(`Realtime trả về HTTP ${response.status}.`);
  }
  if (!response.body) {
    throw new Error("Trình duyệt không cung cấp luồng đọc realtime.");
  }

  options.onState("connected");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";

  while (!signal.aborted) {
    const { done, value } = await reader.read();
    if (done) break;
    pending += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

    let boundary = pending.indexOf("\n\n");
    while (boundary >= 0) {
      const rawFrame = pending.slice(0, boundary);
      pending = pending.slice(boundary + 2);
      const frame = parseSSEFrame(rawFrame);
      if (frame.retry && Number.isFinite(frame.retry)) {
        retryMs = Math.min(Math.max(frame.retry, retryFloorMs), retryCeilingMs);
      }
      if (frame.id) window.sessionStorage.setItem(storageKey, frame.id);
      emitRealtimeFrame(frame, options);
      boundary = pending.indexOf("\n\n");
    }
  }

  return retryMs;
}

export function emitRealtimeFrame(frame: SSEFrame, options: RealtimeSubscriptionOptions) {
  if (frame.event === "replay.gap") {
    options.onGap?.();
    return;
  }
  if (!frame.data || frame.event === "ping" || frame.event === "connected") return;
  try {
    const parsed = JSON.parse(frame.data) as RealtimeEvent;
    if (!parsed || typeof parsed !== "object" || !parsed.event_type) return;
    if (parsed.tenant_id !== options.tenantID) return;
    if (parsed.session_id && parsed.session_id !== options.sessionID) return;
    options.onEvent(parsed);
  } catch {
    // Invalid provider payloads stay outside the operator event feed.
  }
}

function parseSSEFrame(raw: string): SSEFrame {
  const frame: SSEFrame = {};
  const data: string[] = [];
  for (const line of raw.split("\n")) {
    if (!line || line.startsWith(":")) continue;
    const separator = line.indexOf(":");
    const field = separator >= 0 ? line.slice(0, separator) : line;
    const value = separator >= 0 ? line.slice(separator + 1).replace(/^ /, "") : "";
    if (field === "data") data.push(value);
    else if (field === "event") frame.event = value;
    else if (field === "id") frame.id = value;
    else if (field === "retry") frame.retry = Number(value);
  }
  if (data.length) frame.data = data.join("\n");
  return frame;
}

function lastEventStorageKey(tenantID: string, sessionID: string) {
  return `livento.realtime.last-event.${tenantID}.${sessionID}`;
}

/**
 * Forget where the stream stopped, so the next connection replays the gateway's recent events.
 * Used when this page holds no events for the session (reload): resuming "after the last id" would
 * leave the chat/feed empty even though those events were already read before the reload.
 */
export function forgetLastRealtimeEvent(tenantID: string, sessionID: string) {
  try {
    window.sessionStorage.removeItem(lastEventStorageKey(tenantID, sessionID));
  } catch {
    // storage blocked: nothing was remembered either
  }
}

function abortableDelay(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}
