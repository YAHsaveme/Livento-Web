import { useRef, useState } from "react";
import { api } from "../api";
import {
  workspaceCreateAttempt,
  type WorkspaceCreateAttempt,
} from "../customer/workspaceCreateAttempt";
import { AccountControls, openWorkspace } from "./AccountControls";

export function WorkspaceOnboarding() {
  const [name, setName] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  const attempt = useRef<WorkspaceCreateAttempt | null>(null);
  async function create() {
    if (lock.current || name.trim().length < 2) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      attempt.current = workspaceCreateAttempt(attempt.current, name);
      const { name: cleanName, slug, idempotencyKey } = attempt.current;
      const workspace = await api.createWorkspace(cleanName, slug, idempotencyKey);
      openWorkspace(workspace.id);
    } catch {
      setError(
        "Chưa thể tạo workspace. Hãy thử lại; nếu workspace đã được tạo, tải lại trang để tiếp tục.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="studio-gate studio-gate-onboarding">
      <a className="studio-gate-brand" href="/">
        LIVENTO
      </a>
      <section>
        <h1>Tạo workspace đầu tiên</h1>
        <p>Đặt tên doanh nghiệp, sau đó tạo KOL AI và kết nối kênh bán để mở phiên đầu tiên.</p>
        <form
          className="studio-gate-form"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <label>
            Tên doanh nghiệp
            <input
              aria-label="Tên doanh nghiệp"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              required
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button type="submit" disabled={busy || name.trim().length < 2}>
            {busy ? "Đang tạo…" : "Tạo workspace và tiếp tục"}
          </button>
        </form>
        <AccountControls />
      </section>
    </div>
  );
}
