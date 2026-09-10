import { MailPlus } from "lucide-react";
import { useState } from "react";
import type { AssignableWorkspaceRole } from "../../types";
import { ActionButton } from "../common";
import { assignableWorkspaceRoles } from "./workspaceRoles";

export function InviteMemberForm({
  busy,
  onInvite,
}: {
  busy: boolean;
  onInvite: (email: string, role: AssignableWorkspaceRole) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AssignableWorkspaceRole>("viewer");

  async function submit() {
    const value = email.trim().toLowerCase();
    if (!value || !value.includes("@")) return;
    await onInvite(value, role);
    setEmail("");
    setRole("viewer");
  }

  return (
    <form
      className="member-invite-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label>
        <span>Email thành viên</span>
        <input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="ten@doanhnghiep.vn"
          maxLength={254}
          required
        />
      </label>
      <label>
        <span>Vai trò</span>
        <select
          value={role}
          onChange={(event) => setRole(event.target.value as AssignableWorkspaceRole)}
        >
          {assignableWorkspaceRoles.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <small>{assignableWorkspaceRoles.find((item) => item.value === role)?.description}</small>
      </label>
      <ActionButton
        icon={MailPlus}
        label="Gửi lời mời"
        busy={busy}
        disabled={!email.includes("@")}
        onClick={() => void submit()}
      />
    </form>
  );
}
