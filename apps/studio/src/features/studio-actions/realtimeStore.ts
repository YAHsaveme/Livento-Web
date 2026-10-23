import type { RealtimeEvent } from "../../types";

// Realtime events per workspace|session. The stream resumes from last_event_id, so switching
// A -> B -> A must keep A's events; events are merged by event_id.
export function addRealtimeEvent(
  all: Record<string, RealtimeEvent[]>,
  key: string,
  event: RealtimeEvent,
): Record<string, RealtimeEvent[]> {
  const current = all[key] ?? [];
  if (current.some((item) => item.event_id === event.event_id)) return all;
  return { ...all, [key]: [event, ...current].slice(0, 250) };
}
