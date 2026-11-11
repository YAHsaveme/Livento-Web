import { Radio } from "lucide-react";
import type { StreamSession } from "../types";
import {
  clockText,
  liveReentry,
  listTime,
  sessionPageName,
  type PageNames,
} from "../features/session-list/model";
import "./LiveReentryBanner.scss";

/** Fixed strip: a session of this workspace is live and the person is not inside its room. */
export function LiveReentryBanner({
  streams,
  openRoomID,
  pageNames,
  onEnter,
}: {
  streams: StreamSession[];
  openRoomID: string;
  pageNames: PageNames;
  onEnter: (id: string) => void;
}) {
  const reentry = liveReentry(streams, openRoomID);
  if (!reentry) return null;
  const total = reentry.sessions.length + reentry.hidden;
  return (
    <div className="live-reentry-banner" role="status" data-testid="live-reentry-banner">
      <span className="live-reentry-banner__label">
        <Radio size={16} aria-hidden="true" />
        {total > 1 ? `Đang có ${total} phiên live` : "Đang live"}
      </span>
      <ul>
        {reentry.sessions.map((stream) => {
          const since = clockText(listTime(stream).at);
          return (
            <li key={stream.id}>
              <span>
                <strong>{sessionPageName(stream, pageNames)}</strong>
                {since && <small> · từ {since}</small>}
              </span>
              <button type="button" onClick={() => onEnter(stream.id)}>
                Vào phòng live
              </button>
            </li>
          );
        })}
      </ul>
      {reentry.hidden > 0 && (
        <small className="live-reentry-banner__more">và {reentry.hidden} phiên khác</small>
      )}
    </div>
  );
}
