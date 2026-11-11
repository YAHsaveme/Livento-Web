import { Radio } from "lucide-react";
import type { StreamSession } from "../types";
import {
  clockText,
  liveReentry,
  listTime,
  sessionPageName,
  type PageNames,
} from "../features/session-list/model";
import type { LiveElsewhere } from "../studio/workspaceMemory";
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
              <button
                type="button"
                aria-label={`Vào phòng live của ${sessionPageName(stream, pageNames)}`}
                onClick={() => onEnter(stream.id)}
              >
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

/** Another workspace of this user has a live session: suggest it, never switch on our own. */
export function LiveElsewhereBanner({
  items,
  onSwitch,
  onHide,
}: {
  items: LiveElsewhere[];
  onSwitch: (item: LiveElsewhere) => void;
  onHide: () => void;
}) {
  return (
    <div
      className="live-reentry-banner live-reentry-banner--static"
      role="status"
      data-testid="live-elsewhere-banner"
    >
      <span className="live-reentry-banner__label">
        <Radio size={16} aria-hidden="true" />
        Đang live ở nơi khác
      </span>
      <ul>
        {items.map((item) => (
          <li key={item.workspaceID}>
            <span>
              Đang có phiên live ở <strong>{item.name}</strong>
            </span>
            <button
              type="button"
              aria-label={`Chuyển sang không gian làm việc ${item.name}`}
              onClick={() => onSwitch(item)}
            >
              Chuyển sang
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="live-reentry-banner__hide" onClick={onHide}>
        Ẩn
      </button>
    </div>
  );
}
