import type { StreamSession } from "../../types.ts";
import { platformLabel, streamStatusLabel } from "../../labels.ts";
import { sessionTime } from "../session-history/model.ts";

export type SessionTab = "all" | "active" | "ended";
export const sessionTabs: { id: SessionTab; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "active", label: "Đang thực hiện" },
  { id: "ended", label: "Đã kết thúc" },
];
export const sessionPageSize = 12;
/** listStreams reads at most this many sessions (5 pages of 200); more may exist. */
export const sessionReadLimit = 1000;

export const isFinished = (status: string) => ["ended", "canceled", "failed"].includes(status);
const isOnAir = (status: string) => ["live", "paused"].includes(status);
/** Sessions that are on air in some way (the room can be re-entered). */
export const isLiveNow = (status: string) => ["live", "paused", "ending"].includes(status);

/** Page names by platform connection id or external (Page) account id; empty when not loaded. */
export type PageNames = Record<string, string>;

/** Page name when known, otherwise the platform plus the last 4 characters of the account id. */
export function sessionPageName(stream: StreamSession, pageNames: PageNames = {}): string {
  const named = (
    pageNames[stream.platform_connection_id || ""] ||
    pageNames[stream.platform_account_id || ""] ||
    ""
  ).trim();
  if (named) return named;
  const tail = (stream.platform_account_id || stream.id || "").slice(-4);
  return `${platformLabel(stream.platform as never)}${tail ? ` ·${tail}` : ""}`;
}

export function clockText(value: string | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  const part = Object.fromEntries(
    new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(value))
      .map((item) => [item.type, item.value]),
  );
  return `${part.hour}:${part.minute} ${part.day}/${part.month}`;
}

/** "Đang live · Tiêu đề · Tên Page · 14:05 11/11" for the session picker. */
export function sessionOptionLabel(stream: StreamSession, pageNames: PageNames = {}): string {
  return [
    streamStatusLabel(stream.status),
    stream.title,
    sessionPageName(stream, pageNames),
    clockText(listTime(stream).at),
  ]
    .filter(Boolean)
    .join(" · ");
}

export type LiveReentry = { sessions: StreamSession[]; hidden: number };

/**
 * Sessions to offer in the "re-enter the live room" banner. The room the person is standing in is
 * left out; no live sessions (or only the open room) means no banner.
 */
export function liveReentry(
  streams: StreamSession[],
  openRoomID: string,
  max = 3,
): LiveReentry | null {
  const others = streams.filter((stream) => isLiveNow(stream.status) && stream.id !== openRoomID);
  if (!others.length) return null;
  return { sessions: others.slice(0, max), hidden: Math.max(0, others.length - max) };
}

/**
 * Warning before creating or preparing a session while another one is live. Never blocks: the person
 * decides. `exceptID` is the session about to be prepared (it is not "another" session).
 */
export function parallelSessionWarning(
  streams: StreamSession[],
  pageNames: PageNames,
  verb: "Tạo phiên mới" | "Chuẩn bị phiên này",
  exceptID = "",
): string | null {
  const live = streams.filter((stream) => isLiveNow(stream.status) && stream.id !== exceptID);
  if (!live.length) return null;
  const pages = [...new Set(live.map((stream) => sessionPageName(stream, pageNames)))].join(", ");
  return `Đang có phiên live trên ${pages}. ${verb} sẽ chạy song song và dùng chung số phút (trừ phút gấp đôi). Tiếp tục?`;
}

export function listTime(stream: StreamSession) {
  return sessionTime({
    status: stream.status,
    time_kind: stream.time_kind,
    display_at: stream.display_at,
    started_at: stream.actual_start_at,
    ended_at: stream.actual_end_at,
    created_at: stream.created_at,
    // The Web creates drafts with a placeholder planned start; only a really scheduled session may show it.
    scheduled_start_at: stream.scheduled_start_at,
  });
}

const fold = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();

/** Live sessions first, then the newest displayed moment first. */
export function sortSessions(streams: StreamSession[]): StreamSession[] {
  const at = (stream: StreamSession) => Date.parse(listTime(stream).at) || 0;
  return [...streams].sort(
    (left, right) =>
      Number(isOnAir(right.status)) - Number(isOnAir(left.status)) || at(right) - at(left),
  );
}

export function filterSessions(
  streams: StreamSession[],
  tab: SessionTab,
  query: string,
): StreamSession[] {
  const needle = fold(query.trim());
  return sortSessions(streams).filter(
    (stream) =>
      (tab === "all" || (tab === "ended") === isFinished(stream.status)) &&
      (!needle || fold(stream.title || "").includes(needle)),
  );
}
