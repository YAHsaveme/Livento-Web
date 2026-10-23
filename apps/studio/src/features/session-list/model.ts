import type { StreamSession } from "../../types.ts";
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
