import { Wifi } from "lucide-react";
import { streamStatusLabel } from "../labels";
import type {
  ActivityEvent,
  ConnectionMode,
  RealtimeConnectionState,
  RealtimeEvent,
  StatusEvent,
} from "../types";
import { ActivityList } from "./ActivityFeed";
import { Panel, StatusPill } from "./common";
export function RealtimePanel({
  events,
  streamEvents,
  realtimeEvents = [],
  connection,
  realtimeState,
}: {
  events: ActivityEvent[];
  streamEvents: StatusEvent[];
  realtimeEvents?: RealtimeEvent[];
  connection: ConnectionMode;
  realtimeState: RealtimeConnectionState;
}) {
  const timeline: ActivityEvent[] = [
    ...events,
    ...streamEvents.map((event) => ({
      id: "stream-" + event.id,
      at: event.occurred_at,
      title: streamStatusLabel(event.to_status),
      detail: event.reason || streamStatusLabel(event.to_status),
      source: "stream",
      tone: "info" as const,
    })),
    ...realtimeEvents.map((event) => ({
      id: "realtime-" + event.event_id,
      at: event.occurred_at,
      title: "Cập nhật từ hệ thống",
      detail: event.event_type.split(".").slice(-2).join(" "),
      source: "realtime",
      tone: "info" as const,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Panel
      title="Hoạt động phiên"
      icon={Wifi}
      action={
        <StatusPill
          label={
            realtimeState === "connected" || connection === "mock" ? "Đang cập nhật" : "Mất kết nối"
          }
          tone={realtimeState === "connected" ? "good" : "warn"}
        />
      }
    >
      {timeline.length ? (
        <ActivityList events={timeline} compact />
      ) : (
        <p>Chưa có hoạt động trong phiên này.</p>
      )}
    </Panel>
  );
}
