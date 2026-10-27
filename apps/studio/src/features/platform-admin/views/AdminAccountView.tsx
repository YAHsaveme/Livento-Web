import { useEffect, useRef, useState } from "react";
import { changeAdminPassword, opsErrorMessage, passwordProblem } from "../opsApi";

// The operator's own login password. Needs the current one; other open admin sessions stay valid until they expire (15 minutes).
export function AdminAccountView({ token, mock }: { token: string; mock: boolean }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const problem = passwordProblem(current, next, again);

  const submit = async () => {
    if (busy || problem || mock) return;
    controller.current?.abort();
    controller.current = new AbortController();
    setBusy(true);
    setError("");
    setDone(false);
    try {
      await changeAdminPassword(token, current, next, controller.current.signal);
      setDone(true);
      setCurrent("");
      setNext("");
      setAgain("");
    } catch (failure) {
      if (!(failure instanceof Error && failure.name === "AbortError"))
        setError(opsErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="admin-account-title">
      <h2 id="admin-account-title">Mật khẩu quản trị</h2>
      <p>Đổi mật khẩu đăng nhập trang quản trị. Từ lần đăng nhập sau dùng mật khẩu mới.</p>
      {mock ? <p role="note">Bản xem trước: không đổi được mật khẩu.</p> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        autoComplete="off"
      >
        <label>
          Mật khẩu hiện tại
          <input
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </label>
        <label>
          Mật khẩu mới (ít nhất 10 ký tự)
          <input
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </label>
        <label>
          Nhập lại mật khẩu mới
          <input
            type="password"
            autoComplete="new-password"
            value={again}
            onChange={(e) => setAgain(e.target.value)}
          />
        </label>
        {current || next || again ? <p role="note">{problem}</p> : null}
        <button
          type="submit"
          className="platform-admin__primary"
          disabled={busy || Boolean(problem) || mock}
        >
          {busy ? "Đang lưu…" : "Đổi mật khẩu"}
        </button>
      </form>
      {error ? <p role="alert">{error}</p> : null}
      {done ? <p role="status">Đã đổi mật khẩu. Lần đăng nhập sau dùng mật khẩu mới.</p> : null}
    </section>
  );
}
