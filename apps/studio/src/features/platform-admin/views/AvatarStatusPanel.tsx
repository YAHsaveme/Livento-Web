import { useState } from "react";
import {
  avatarActivationBlocker,
  avatarStatusLabel,
  type Avatar,
  type AvatarStatus,
} from "../avatarContracts";

const confirmCopy = (a: Avatar): Record<AvatarStatus, string> => ({
  active: `Avatar “${a.display_name}” sẽ hiện trong danh sách chọn của khách.`,
  hidden: `Avatar “${a.display_name}” sẽ không còn hiện cho khách chọn mới. Các phiên đã lưu vẫn chạy.`,
  retired: `Avatar “${a.display_name}” sẽ biến mất khỏi danh sách chọn của mọi khách. Các phiên đã lưu vẫn chạy.`,
});
const actionLabel: Record<AvatarStatus, string> = {
  active: "Bật avatar",
  hidden: "Ẩn avatar",
  retired: "Gỡ avatar",
};

// Status change with confirmation. Retiring also needs the slug typed back; every change needs a reason.
export function AvatarStatusPanel({
  avatar,
  busy,
  onConfirm,
}: {
  avatar: Avatar;
  busy: boolean;
  onConfirm: (status: AvatarStatus, reason: string) => void;
}) {
  const [target, setTarget] = useState<AvatarStatus | null>(null);
  const [reason, setReason] = useState("");
  const [slug, setSlug] = useState("");
  const options = (["active", "hidden", "retired"] as const).filter((s) => s !== avatar.status);
  const blocker = avatarActivationBlocker(avatar);
  const reasonLength = [...reason.trim()].length;
  const ready =
    target !== null &&
    reasonLength >= 3 &&
    reasonLength <= 64 &&
    (target !== "retired" || slug === avatar.slug);
  const close = () => {
    setTarget(null);
    setReason("");
    setSlug("");
  };
  return (
    <section className="platform-admin__avatar-status" aria-labelledby="avatar-status-title">
      <h4 id="avatar-status-title">
        Trạng thái: <strong>{avatarStatusLabel[avatar.status]}</strong>
      </h4>
      {!target ? (
        <div className="platform-admin__avatar-actions">
          {options.map((status) => (
            <button
              key={status}
              type="button"
              className="platform-admin__ghost"
              disabled={busy || (status === "active" && Boolean(blocker))}
              onClick={() => setTarget(status)}
            >
              {actionLabel[status]}
            </button>
          ))}
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!ready || !target) return;
            onConfirm(target, reason.trim());
            close();
          }}
        >
          <p role="alert">{confirmCopy(avatar)[target]}</p>
          <label>
            Lý do (3–64 ký tự)
            <input
              value={reason}
              maxLength={64}
              onChange={(event) => setReason(event.target.value)}
              autoComplete="off"
              required
            />
          </label>
          {target === "retired" ? (
            <label>
              Gõ lại mã định danh “{avatar.slug}” để xác nhận
              <input
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                required
              />
            </label>
          ) : null}
          <div className="platform-admin__avatar-actions">
            <button type="submit" className="platform-admin__primary" disabled={busy || !ready}>
              Xác nhận: {actionLabel[target]}
            </button>
            <button type="button" className="platform-admin__ghost" onClick={close}>
              Hủy
            </button>
          </div>
        </form>
      )}
      {blocker && avatar.status !== "active" ? <p>{blocker}</p> : null}
    </section>
  );
}
