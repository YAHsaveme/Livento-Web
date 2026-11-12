import { Database, Globe2, Plus } from "lucide-react";
import { useState } from "react";
import type { Workspace } from "../../types";
import { ActionButton, EmptyState, ListRow, Panel } from "../common";

export function WorkspaceSummary({
  workspaces,
  activeTenantID,
  busy,
  onCreate,
}: {
  workspaces: Workspace[];
  activeTenantID: string;
  busy: boolean;
  onCreate: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState("");

  async function submit() {
    const value = name.trim();
    if (value.length < 2) return;
    await onCreate(value);
    setName("");
  }

  return (
    <Panel title="Không gian làm việc và nhóm làm việc" icon={Globe2}>
      <form
        className="inline-controls workspace-create"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
          placeholder="Tên không gian hoặc nhóm"
          aria-label="Tên không gian làm việc hoặc nhóm"
        />
        <ActionButton
          icon={Plus}
          label="Tạo nhóm"
          busy={busy}
          disabled={name.trim().length < 2}
          onClick={() => void submit()}
          compact
        />
      </form>
      <div className="list-stack workspace-list">
        {workspaces.length === 0 ? (
          <EmptyState
            icon={Database}
            title="Chưa có không gian quản lý"
            text="Tạo nhóm đầu tiên để bắt đầu."
          />
        ) : (
          workspaces.map((workspace) => (
            <div
              className={workspace.id === activeTenantID ? "workspace-active" : ""}
              key={workspace.id}
            >
              <ListRow
                title={workspace.name}
                subtitle={workspace.slug}
                meta={workspace.id === activeTenantID ? "Đang sử dụng" : workspace.id}
                icon={Database}
              />
            </div>
          ))
        )}
      </div>
    </Panel>
  );
}
