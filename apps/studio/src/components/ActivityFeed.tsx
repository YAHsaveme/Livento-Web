import { Activity } from "lucide-react";
import { activitySourceLabel } from "../labels";
import type { ActivityEvent } from "../types";
import { Panel } from "./common";

export function ActivityFeed({
  events,
  compact = false,
}: {
  events: ActivityEvent[];
  compact?: boolean;
}) {
  return (
    <Panel title="Dòng hoạt động" icon={Activity}>
      <ActivityList events={events} compact={compact} />
    </Panel>
  );
}

export function ActivityList({
  events,
  compact = false,
}: {
  events: ActivityEvent[];
  compact?: boolean;
}) {
  return (
    <div className={compact ? "activity-feed compact" : "activity-feed"}>
      {events.map((event) => (
        <div key={event.id} className={`activity-row ${event.tone}`}>
          <span>
            {Number.isNaN(Date.parse(event.at))
              ? event.at
              : new Date(event.at).toLocaleTimeString("vi-VN")}
          </span>
          <div>
            <strong>{event.title}</strong>
            <p>{event.detail}</p>
            <small>{activitySourceLabel(event.source)}</small>
          </div>
        </div>
      ))}
    </div>
  );
}
