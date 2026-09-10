import { CheckCircle2, ListChecks, ShieldCheck } from "lucide-react";
import { moderationActionLabel, moderationStatusLabel, severityLabel } from "../labels";
import type { ModerationQueueItem, RuleEvaluationResult } from "../types";
import { ActionButton, Panel, StatusPill, Toggle } from "./common";

export function ModerationPanel({
  items,
  text,
  result,
  autoModeration,
  busyAction,
  onText,
  onAutoModeration,
  onEvaluate,
  onApprove,
}: {
  items: ModerationQueueItem[];
  text: string;
  result: RuleEvaluationResult | null;
  autoModeration: boolean;
  busyAction: string | null;
  onText: (value: string) => void;
  onAutoModeration: (value: boolean) => void;
  onEvaluate: () => void;
  onApprove: (item: ModerationQueueItem) => void;
}) {
  return (
    <div className="moderation-layout">
      <Panel
        title="Kiểm duyệt nội dung"
        icon={ShieldCheck}
        action={
          <Toggle checked={autoModeration} onChange={onAutoModeration} label="Tự động chặn" />
        }
      >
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

      <Panel title="Hàng đợi kiểm duyệt" icon={ListChecks}>
        <div className="queue-list">
          {items.map((item) => (
            <div key={item.id} className="moderation-row">
              <div>
                <strong>{item.author_username || item.source_type}</strong>
                <p>{item.content_text}</p>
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
                  label={moderationStatusLabel(item.status)}
                  tone={item.status === "approved" ? "good" : "warn"}
                />
                <ActionButton
                  icon={CheckCircle2}
                  label="Duyệt"
                  busy={busyAction === `mod-${item.id}`}
                  onClick={() => onApprove(item)}
                  compact
                  variant="secondary"
                />
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
