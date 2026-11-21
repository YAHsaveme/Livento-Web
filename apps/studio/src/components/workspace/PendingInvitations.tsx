import { Clock3, Mail, X } from "lucide-react";
import { roleLabel } from "../../labels";
import type { WorkspaceInvitation } from "../../types";
import { ActionButton, EmptyState, StatusPill } from "../common";
import { usePaged } from "../common/Pager";

export function PendingInvitations({
  invitations,
  busyAction,
  onRevoke,
}: {
  invitations: WorkspaceInvitation[];
  busyAction: string | null;
  onRevoke: (invitation: WorkspaceInvitation) => Promise<void>;
}) {
  const paged = usePaged(invitations, 10);
  return (
    <section className="pending-invitations" aria-labelledby="pending-invitations-title">
      <header>
        <div>
          <Clock3 size={16} />
          <strong id="pending-invitations-title">Lời mời đang chờ</strong>
        </div>
        <span>{invitations.length}</span>
      </header>
      {invitations.length === 0 ? (
        <EmptyState
          icon={Mail}
          title="Không có lời mời đang chờ"
          text="Các lời mời chưa được chấp nhận sẽ xuất hiện tại đây."
        />
      ) : (
        <div className="invitation-list">
          {paged.rows.map((invitation) => (
            <div className="invitation-row" key={invitation.id}>
              <div>
                <strong>{invitation.email}</strong>
                <span>Hết hạn {new Date(invitation.expires_at).toLocaleString("vi-VN")}</span>
              </div>
              <StatusPill label={roleLabel(invitation.role)} tone="info" />
              <ActionButton
                icon={X}
                label="Thu hồi"
                compact
                variant="danger"
                busy={busyAction === `invitation-revoke-${invitation.id}`}
                onClick={() => void onRevoke(invitation)}
              />
            </div>
          ))}
          {paged.pager}
        </div>
      )}
    </section>
  );
}
