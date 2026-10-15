import { useEffect, useState, useRef } from "react";
import { hasPlatformClaim } from "../session";

interface Policy {
  version: number;
  target_seconds: number;
  full_runs: number;
  part_runs: number;
}
const messages: Record<string, string> = {
  AUTHORING_SETTINGS_CHANGED:
    "Cấu hình vừa được quản trị viên khác thay đổi. Tải lại trước khi lưu.",
  AUTHORING_SETTINGS_INVALID:
    "Kiểm tra lại giá trị: thời lượng 1–20 phút, tạo toàn bộ 1–10 lượt, tạo từng phần 1–100 lượt.",
  AUTHORING_SETTINGS_UNAVAILABLE:
    "Dịch vụ cấu hình chưa sẵn sàng. Các giá trị đang áp dụng vẫn được giữ.",
  PLATFORM_ADMIN_FORBIDDEN:
    "Phiên đăng nhập quản trị đã hết hạn hoặc không có quyền. Đăng nhập lại để tiếp tục.",
};

async function requestPolicy(token: string, signal: AbortSignal, body?: Policy): Promise<Policy> {
  if (!hasPlatformClaim(token)) throw new Error(messages.PLATFORM_ADMIN_FORBIDDEN);
  const base = (import.meta.env.VITE_LIVENTO_API_BASE_URL || "/api/v1").replace(/\/$/, "");
  const response = await fetch(`${base}/platform-admin/authoring-settings`, {
    method: body ? "PUT" : "GET",
    signal,
    credentials: "omit",
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      messages[data?.error?.code || data?.code] || messages.AUTHORING_SETTINGS_UNAVAILABLE,
    );
  if (
    ![data?.version, data?.target_seconds, data?.full_runs, data?.part_runs].every(Number.isInteger)
  )
    throw new Error("Máy chủ trả cấu hình không hợp lệ. Chưa thay đổi giá trị nào.");
  return data;
}

export function AuthoringSettingsView({ token, mock }: { token: string; mock: boolean }) {
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);
  const identity = useRef({ token, mock });
  identity.current = { token, mock };
  useEffect(() => {
    const controller = new AbortController();
    setPolicy(null);
    setBusy(false);
    setMessage("");
    if (mock) {
      setPolicy({ version: 1, target_seconds: 360, full_runs: 3, part_runs: 10 });
      return;
    }
    void requestPolicy(token, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setPolicy(value);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setMessage(
            error instanceof Error ? error.message : messages.AUTHORING_SETTINGS_UNAVAILABLE,
          );
      });
    return () => controller.abort();
  }, [token, mock, reload]);
  const save = async () => {
    if (!policy || mock) return;
    const current = () => identity.current.token === token && identity.current.mock === mock;
    setBusy(true);
    setMessage("");
    try {
      const saved = await requestPolicy(token, new AbortController().signal, policy);
      if (!current()) return;
      setPolicy(saved);
      setMessage(
        "Đã lưu cấu hình. Yêu cầu soạn mới sẽ dùng giá trị này; kịch bản đang tạo tiếp tục dùng thời lượng đã chọn.",
      );
    } catch (error) {
      if (!current()) return;
      setMessage(error instanceof Error ? error.message : messages.AUTHORING_SETTINGS_UNAVAILABLE);
    } finally {
      if (current()) setBusy(false);
    }
  };
  return (
    <section
      className="platform-admin__section platform-admin__authoring-settings"
      aria-labelledby="authoring-settings-title"
    >
      <h2 id="authoring-settings-title">Cấu hình soạn kịch bản</h2>
      <p>
        Giới hạn tính tại máy chủ cho mỗi phiên. Lỗi mạng với cùng yêu cầu dùng lại lượt đã ghi
        nhận.
      </p>
      {policy ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label>
            Thời lượng mục tiêu mỗi sản phẩm (phút)
            <input
              type="number"
              min={1}
              max={20}
              step={1}
              required
              value={policy.target_seconds / 60}
              disabled={busy || mock}
              onChange={(event) =>
                setPolicy({ ...policy, target_seconds: Number(event.target.value) * 60 })
              }
            />
          </label>
          <label>
            Lượt soạn toàn bộ mỗi phiên (gồm lần đầu)
            <input
              type="number"
              min={1}
              max={10}
              step={1}
              required
              value={policy.full_runs}
              disabled={busy || mock}
              onChange={(event) => setPolicy({ ...policy, full_runs: Number(event.target.value) })}
            />
          </label>
          <label>
            Lượt soạn lại từng phần mỗi phiên
            <input
              type="number"
              min={1}
              max={100}
              step={1}
              required
              value={policy.part_runs}
              disabled={busy || mock}
              onChange={(event) => setPolicy({ ...policy, part_runs: Number(event.target.value) })}
            />
          </label>
          <p>
            Lượt từng phần dùng ngân sách riêng và giữ nguyên các phần khác. Giảm giới hạn không xóa
            kịch bản đã tạo.
          </p>
          <button type="submit" disabled={busy || mock}>
            {busy ? "Đang lưu…" : "Lưu cấu hình"}
          </button>
        </form>
      ) : !message ? (
        <p role="status">Đang tải cấu hình…</p>
      ) : null}
      {mock && <p role="status">Bản xem trước. Đăng nhập quản trị để thay đổi cấu hình thực tế.</p>}
      {message && <p role="status">{message}</p>}
      <button type="button" disabled={busy} onClick={() => setReload((value) => value + 1)}>
        Tải lại cấu hình
      </button>
    </section>
  );
}
