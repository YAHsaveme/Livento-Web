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
        "Chưa thể tạo không gian làm việc. Hãy thử lại; nếu không gian làm việc đã được tạo, tải lại trang để tiếp tục.",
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
        <ol className="studio-gate-steps" aria-label="Các bước thiết lập">
          {["Tạo doanh nghiệp", "Kết nối kênh bán", "Tạo phiên livestream"].map((label, index) => (
            <li key={label} aria-current={index === 0 ? "step" : undefined}>
              <b>{index + 1}</b>
              {label}
            </li>
          ))}
        </ol>
        <h1>Tạo doanh nghiệp đầu tiên</h1>
        <p>
          Đặt tên doanh nghiệp, kết nối kênh bán, rồi tạo phiên livestream và chọn avatar, giọng nói
          cho từng phiên.
        </p>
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
            {busy ? "Đang tạo…" : "Tạo doanh nghiệp và tiếp tục"}
          </button>
        </form>
        <AccountControls variant="sidebar" />
      </section>
    </div>
  );
}
