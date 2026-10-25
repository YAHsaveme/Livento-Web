import {
  createContext,
  memo,
  useContext,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Bot,
  CheckCheck,
  ChevronDown,
  CircleHelp,
  CircleMinus,
  Clock,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { api } from "../../api";
import { liveFollowInstance } from "../../features/live-follow/instance";
import type { LiveFollow, LiveFollowView } from "../../features/live-follow/liveFollow.ts";
import type { LabelTone } from "../../features/live-follow/liveFollowCopy.ts";
import { verifiedUnitText, type UnitRef } from "../../features/live-follow/unitText.ts";
import type { MerchantPreparation } from "../../types";

// null = feature off (flag off): every piece below renders nothing.
export const LiveFollowContext = createContext<LiveFollow | null>(liveFollowInstance);

const noopSubscribe = () => () => undefined;
const hiddenView: LiveFollowView = { visible: false, position: null, stale: false, confirmedAt: 0 };

function useFollowView(follow: LiveFollow | null): LiveFollowView {
  return useSyncExternalStore(
    follow ? follow.subscribe : noopSubscribe,
    follow ? follow.getView : () => hiddenView,
  );
}

const preparations = new Map<string, Promise<MerchantPreparation | null>>();
const productNames = new Map<string, Promise<Map<string, string>>>();

function loadPreparation(tenantID: string, sessionID: string, versionId: string) {
  const key = `${tenantID}|${sessionID}|${versionId}`;
  let pending = preparations.get(key);
  if (!pending) {
    pending = api.getMerchantPreparation(tenantID, sessionID).catch(() => null);
    preparations.set(key, pending);
    // A failed read must be retried later, not remembered.
    void pending.then((value) => value === null && preparations.delete(key));
  }
  return pending;
}

function loadProductNames(tenantID: string) {
  let pending = productNames.get(tenantID);
  if (!pending) {
    pending = api
      .listProducts(tenantID, true)
      .then((list) => new Map(list.map((product) => [product.id, product.name])))
      .catch(() => new Map<string, string>());
    productNames.set(tenantID, pending);
  }
  return pending;
}

function clock(ms: number) {
  return new Date(ms).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

// Where the AI host is, under the live status and outside the video. Content text appears only
// when it proves to be the approved paragraph (hash match); otherwise only "Phần n/m".
export function LiveFollowStrip({ tenantID, sessionID }: { tenantID: string; sessionID: string }) {
  const follow = useContext(LiveFollowContext);
  const view = useFollowView(follow);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<{ ref: string; value: string } | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const position = view.position;
  const unit: UnitRef | null = position?.unit ?? null;
  const unitRef = unit ? `${unit.versionId}|${unit.productId}|${unit.unitIndex}|${unit.sha}` : "";
  const productId = position?.productId ?? "";
  const visible = view.visible && position !== null;

  useEffect(() => setOpen(false), [unitRef]);

  useEffect(() => {
    if (!follow || !visible) return;
    const timer = window.setInterval(() => follow.tick(), 5_000);
    return () => window.clearInterval(timer);
  }, [follow, visible]);

  useEffect(() => {
    if (!visible || !productId) return;
    let live = true;
    void loadProductNames(tenantID).then((map) => live && setNames(map));
    return () => {
      live = false;
    };
  }, [visible, tenantID, productId]);

  useEffect(() => {
    if (!unit) return;
    let live = true;
    void loadPreparation(tenantID, sessionID, unit.versionId).then(async (preparation) => {
      const value = preparation ? await verifiedUnitText(preparation, unit) : null;
      if (live && value) setText({ ref: unitRef, value });
    });
    return () => {
      live = false;
    };
    // unitRef is the identity of `unit`.
  }, [tenantID, sessionID, unitRef]);

  if (!visible || !position) return null;
  const shown = !view.stale && text && text.ref === unitRef ? text.value : "";
  const name = productId ? names.get(productId) : "";
  const announce = view.stale ? "Chưa cập nhật trạng thái người dẫn AI" : position.announce;

  return (
    <section
      className={`live-follow${view.stale ? " is-stale" : ""}`}
      aria-label="Người dẫn AI đang ở đâu"
      data-phase={view.stale ? "stale" : position.headline}
    >
      <p className="live-follow-line">
        <Bot size={16} aria-hidden="true" />
        <strong>AI:</strong>
        {view.stale ? (
          <>
            <span>Chưa cập nhật</span>
            <span className="live-follow-muted">· lúc {clock(view.confirmedAt)}</span>
          </>
        ) : (
          <>
            <span>{position.headline}</span>
            {position.part && (
              <span className="live-follow-muted">
                · Phần {position.part.n}/{position.part.m}
              </span>
            )}
            {position.resume && (
              <span className="live-follow-muted">· Sau đó tiếp Phần {position.resume.n}</span>
            )}
            {name && !position.resume && <span className="live-follow-muted">· {name}</span>}
          </>
        )}
      </p>
      {view.stale && <p className="live-follow-note">Live có thể vẫn đang phát.</p>}
      {shown && (
        <button
          type="button"
          className="live-follow-text"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <span>{shown}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
      <p className="live-follow-sr" role="status" aria-live="polite">
        {announce}
      </p>
    </section>
  );
}

const icons: Record<LabelTone, typeof Clock> = {
  wait: Clock,
  work: Sparkles,
  done: CheckCheck,
  skip: CircleMinus,
  warn: TriangleAlert,
  unknown: CircleHelp,
};

// One small status line under a viewer comment. Re-renders only when its own label changes.
export const CommentFollowBadge = memo(function CommentFollowBadge({
  commentKey,
}: {
  commentKey?: string;
}) {
  const follow = useContext(LiveFollowContext);
  const label = useSyncExternalStore(follow ? follow.subscribe : noopSubscribe, () =>
    follow ? follow.labelFor(commentKey) : null,
  );
  const [open, setOpen] = useState(false);
  const detailId = useId();
  if (!label) return null;
  const Icon = icons[label.tone];
  const body = (
    <>
      <Icon size={13} aria-hidden="true" />
      <span>{label.text}</span>
    </>
  );
  return (
    // aria-live off: the chat log announces new comments, never each label change.
    <div className={`live-follow-badge is-${label.tone}`} aria-live="off">
      {label.detail ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={detailId}
          onClick={() => setOpen((value) => !value)}
        >
          {body}
          <ChevronDown size={13} aria-hidden="true" />
        </button>
      ) : (
        <span className="live-follow-badge-static">{body}</span>
      )}
      {label.detail && open && <small id={detailId}>{label.detail}</small>}
    </div>
  );
});
