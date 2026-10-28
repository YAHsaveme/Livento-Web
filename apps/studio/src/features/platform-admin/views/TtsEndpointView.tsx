import { useEffect, useRef, useState } from "react";
import {
  changeTtsEndpoint,
  clearTtsEndpoint,
  opsErrorMessage,
  readTtsEndpoint,
  ttsAddressProblem,
} from "../opsApi";
import { AdminState } from "../components/AdminState";
import { useAdminQuery } from "../useAdminQuery";
import { FaultCard, OptionalDataCard } from "../../../studio/StudioFaults";

type Pending = { kind: "set"; address: string } | { kind: "clear" } | null;

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("vi-VN") : "");

// The address of the rented GPU that speaks for the AI host. The Runtime keeps it and checks the new server answers before it
// saves, so a typo is refused instead of silencing a live. It applies to sessions already live within a few seconds.
export function TtsEndpointView({ token, mock }: { token: string; mock: boolean }) {
  const [reload, setReload] = useState(0);
  const [address, setAddress] = useState("");
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const controller = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLDivElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  // A confirmation that changes a live system must be announced: focus moves into it and returns to the button that opened it.
  useEffect(() => {
    if (pending) {
      opener.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.current?.focus();
      return;
    }
    if (opener.current?.isConnected) opener.current.focus();
    opener.current = null;
  }, [pending]);
  const state = useAdminQuery({
    token,
    key: `tts-endpoint|${mock}|${reload}`,
    enabled: !mock,
    load: (signal) => readTtsEndpoint(token, signal),
  });
  const refresh = () => setReload((n) => n + 1);
  const current = state.kind === "ready" ? state.data : null;
  const problem = address ? ttsAddressProblem(address) : "";

  const apply = async () => {
    if (!pending || busy) return;
    controller.current?.abort();
    controller.current = new AbortController();
    setBusy(true);
    setMessage("");
    setFailure("");
    try {
      const out =
        pending.kind === "set"
          ? await changeTtsEndpoint(token, pending.address, controller.current.signal)
          : await clearTtsEndpoint(token, controller.current.signal);
      setMessage(
        pending.kind === "set"
          ? `Đã đổi sang ${out.base_url}. Máy chủ mới đã trả lời; phiên đang live dùng địa chỉ mới trong vài giây.`
          : `Đã quay về địa chỉ trong cấu hình gốc (${out.base_url}).`,
      );
      setAddress("");
      setPending(null);
      refresh();
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) {
        setFailure(opsErrorMessage(error));
        setPending(null);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="admin-tts-endpoint-title">
      <h2 id="admin-tts-endpoint-title">Máy chủ giọng nói</h2>
      <p>
        Địa chỉ GPU đang đọc lời cho người dẫn AI. Khi thuê GPU mới có IP khác, dán địa chỉ mới vào
        đây thay vì sửa file trên máy chủ. Hệ thống gọi thử máy chủ mới trước khi lưu; không trả lời
        thì giữ nguyên địa chỉ cũ. GPU mới phải cùng loại và cùng mật khẩu truy cập.
      </p>
      {mock ? <p role="note">Bản xem trước: không có dữ liệu thật.</p> : null}
      {message ? <p role="status">{message}</p> : null}
      {failure ? <p role="alert">{failure}</p> : null}
      {mock ? null : state.kind === "idle" || state.kind === "loading" ? (
        <AdminState kind="loading" />
      ) : state.kind === "forbidden" ? (
        <FaultCard title="Không có quyền" body="Bạn không có quyền xem máy chủ giọng nói." />
      ) : state.kind === "disabled" ? (
        <FaultCard title="Chưa bật" body="Chức năng này chưa được bật trên máy chủ." />
      ) : state.kind === "unavailable" ? (
        <OptionalDataCard label="địa chỉ máy chủ giọng nói" onRetry={refresh} />
      ) : current ? (
        <>
          <dl>
            <dt>Đang dùng</dt>
            <dd>
              <strong>{current.base_url}</strong>{" "}
              {current.reachable ? "(đang trả lời)" : "(KHÔNG trả lời)"}
            </dd>
            <dt>Nguồn</dt>
            <dd>
              {current.source === "override"
                ? `Admin đặt${current.updated_by ? ` bởi ${current.updated_by}` : ""}${current.updated_at ? ` lúc ${when(current.updated_at)}` : ""}`
                : "Cấu hình gốc trên máy chủ"}
            </dd>
            {current.source === "override" ? (
              <>
                <dt>Cấu hình gốc</dt>
                <dd>{current.env_base_url}</dd>
              </>
            ) : null}
          </dl>
          <button type="button" className="platform-admin__ghost" onClick={refresh}>
            Kiểm tra lại
          </button>
          <form
            autoComplete="off"
            onSubmit={(event) => {
              event.preventDefault();
              if (!problem && address.trim() && !busy)
                setPending({ kind: "set", address: address.trim() });
            }}
          >
            <label>
              Địa chỉ mới (ví dụ http://203.0.113.9:52226)
              <input
                value={address}
                maxLength={200}
                inputMode="url"
                onChange={(event) => setAddress(event.target.value)}
              />
            </label>
            {problem ? <p role="note">{problem}</p> : null}
            <button
              type="submit"
              className="platform-admin__primary"
              disabled={busy || !address.trim() || Boolean(problem)}
            >
              Kiểm tra và đổi
            </button>
          </form>
          {current.source === "override" ? (
            <button
              type="button"
              className="platform-admin__ghost"
              disabled={busy}
              onClick={() => setPending({ kind: "clear" })}
            >
              Quay về địa chỉ cấu hình gốc
            </button>
          ) : null}
        </>
      ) : null}
      {pending ? (
        <div
          ref={dialog}
          tabIndex={-1}
          role="alertdialog"
          aria-labelledby="tts-confirm-title"
          className="platform-admin__confirm"
        >
          <h3 id="tts-confirm-title">
            {pending.kind === "set" ? "Đổi máy chủ giọng nói?" : "Quay về địa chỉ gốc?"}
          </h3>
          <p>
            {pending.kind === "set"
              ? `Địa chỉ mới: ${pending.address}. Phiên đang live sẽ chuyển sang máy chủ này trong vài giây; nếu giọng khác loại, người nghe sẽ nghe giọng đổi giữa chừng.`
              : "Phiên đang live sẽ chuyển về địa chỉ trong cấu hình gốc trong vài giây."}
          </p>
          <button
            type="button"
            className="platform-admin__primary"
            disabled={busy}
            onClick={() => void apply()}
          >
            {busy ? "Đang kiểm tra…" : "Xác nhận đổi"}
          </button>
          <button
            type="button"
            className="platform-admin__ghost"
            disabled={busy}
            onClick={() => setPending(null)}
          >
            Không, giữ nguyên
          </button>
        </div>
      ) : null}
    </section>
  );
}
