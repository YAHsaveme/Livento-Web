import { CheckCircle2, ListChecks, ShieldCheck } from "lucide-react";
import { moderationActionLabel, moderationStatusLabel, severityLabel } from "../labels";
import { approvalOutcome } from "../features/studio-actions/moderationOutcome";
import type { ModerationQueueEvent, ModerationQueueItem, RuleEvaluationResult } from "../types";
import { ActionButton, Panel, StatusPill } from "./common";
import { usePaged } from "./common/Pager";

export function ModerationPanel({
  operations = false,
  items,
  approvalEvents,
  text,
  result,
  busyAction,
  onText,
  onEvaluate,
  onApprove,
}: {
  operations?: boolean;
  items: ModerationQueueItem[];
  approvalEvents: Record<string, ModerationQueueEvent[]>;
  text: string;
  result: RuleEvaluationResult | null;
  busyAction: string | null;
  onText: (value: string) => void;
  onEvaluate: () => void;
  onApprove: (item: ModerationQueueItem) => void;
}) {
  const paged = usePaged(items, 10);
  return (
    <div className="moderation-layout">
      {operations && (
        <Panel title="Thử quy tắc nội dung" icon={ShieldCheck}>
          <textarea
            className="script-input"
            value={text}
            onChange={(event) => onText(event.target.value)}
          />
          <ActionButton
            icon={ShieldCheck}
            label="Kiểm tra ngay"
            busy={busyAction === "moderation-evaluate"}
            onClick={onEvaluate}
          />
          {result && (
            <div className={`evaluation ${result.passed ? "good" : "warn"}`}>
              <strong>{moderationActionLabel(result.action)}</strong>
              <span>
                Rủi ro {Math.round(result.risk_score * 100)}% · {result.policy_reason}
              </span>
            </div>
          )}
        </Panel>
      )}

      {!operations && (
        <Panel title="Bình luận cần duyệt" icon={ListChecks}>
          {items.length === 0 && <p>Không có bình luận chờ duyệt.</p>}
          <div className="queue-list">
            {paged.rows.map((item) => {
              const outcome = approvalOutcome(item, approvalEvents[item.id]);
              return (
                <div key={item.id} className="moderation-row">
                  <div>
                    <strong>{item.author_username || item.source_type}</strong>
                    <p>{item.content_text}</p>
                    {outcome.kind !== "none" && (
                      <small role="status" className={`moderation-outcome ${outcome.kind}`}>
                        {outcome.detail}
                      </small>
                    )}
                    <div className="tag-row">
                      {item.categories?.map((category) => (
                        <span key={category}>{category}</span>
                      ))}
                    </div>
                  </div>
                  <div className="row-actions">
                    <StatusPill
                      label={severityLabel(item.severity)}
                      tone={
                        item.severity === "high" || item.severity === "critical" ? "danger" : "info"
                      }
                    />
                    <StatusPill
                      label={
                        outcome.kind === "none" ? moderationStatusLabel(item.status) : outcome.label
                      }
                      tone={item.status === "approved" && outcome.kind === "none" ? "good" : "warn"}
                    />
                    <ActionButton
                      icon={CheckCircle2}
                      label="Duyệt"
                      busy={busyAction === `mod-${item.id}`}
                      onClick={() => onApprove(item)}
                      disabled={[
                        "approved",
                        "rejected",
                        "blocked",
                        "resolved",
                        "cancelled",
                      ].includes(item.status)}
                      compact
                      variant="secondary"
                    />
                  </div>
                </div>
              );
            })}
          </div>
          {paged.pager}
        </Panel>
      )}
    </div>
  );
}
