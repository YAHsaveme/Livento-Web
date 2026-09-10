import { Clock3, Wifi } from "lucide-react";
import { streamStatusLabel } from "../labels";
import type { ActivityEvent, ConnectionMode, StatusEvent } from "../types";
import { ActivityList } from "./ActivityFeed";
import { Panel, StatusPill } from "./common";

export function RealtimePanel({
  events,
  streamEvents,
  connection,
}: {
  events: ActivityEvent[];
  streamEvents: StatusEvent[];
  connection: ConnectionMode;
}) {
  return (
    <div className="two-column">
      <Panel
        title="Hoạt động trực tiếp"
        icon={Wifi}
        action={
          <StatusPill
            label={connection === "connected" ? "Đang cập nhật" : "Chế độ xem thử"}
            tone={connection === "connected" ? "good" : "warn"}
          />
        }
      >
        <ActivityList events={events} compact />
      </Panel>
      <Panel title="Lịch sử trạng thái phiên" icon={Clock3}>
        <div className="event-stack">
          {streamEvents.map((event) => (
            <div key={event.id} className="event-row">
              <span>{streamStatusLabel(event.to_status)}</span>
              <small>{event.occurred_at}</small>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
