import { useEffect, useState, type FormEvent } from "react";
import type { MediaOrdersApi } from "../mediaOrdersApi";
import { answeredButUnreadable, mediaOrderErrorText, refusedByServer } from "../mediaOrdersApi";
import { maxNoteChars, noteToSend, noteWasStored, type MediaNote } from "../mediaOrderContracts";

const when = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

/** Internal team notes of one order. Append-only; the customer never sees them. */
export function MediaOrderNotes({ api, orderId }: { api: MediaOrdersApi; orderId: string }) {
  const [notes, setNotes] = useState<MediaNote[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setNotes(null);
    setLoadError("");
    api.listNotes(orderId, controller.signal).then(
      (list) => {
        if (!controller.signal.aborted) setNotes(list);
      },
      (error) => {
        if (!controller.signal.aborted) setLoadError(mediaOrderErrorText(error));
      },
    );
    return () => controller.abort();
  }, [api, orderId, reload]);
  const count = Array.from(text).length;
  const sendable = noteToSend(text);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending || !sendable) return;
    setSending(true);
    setSendError("");
    const sentAt = Date.now();
    try {
      const note = await api.addNote(orderId, sendable);
      setNotes((list) => [...(list ?? []), note]);
      setText("");
    } catch (error) {
      if (refusedByServer(error)) {
        setSendError(mediaOrderErrorText(error));
      } else {
        // The note may have been stored even though the answer was lost: look before offering a retry.
        let stored = answeredButUnreadable(error);
        try {
          const list = await api.listNotes(orderId, new AbortController().signal);
          setNotes(list);
          stored = stored || noteWasStored(list, sendable, sentAt);
        } catch {
          setReload((n) => n + 1);
        }
        if (stored) setText("");
        else setSendError(mediaOrderErrorText(error));
      }
    } finally {
      setSending(false);
    }
  }
  return (
    <section aria-labelledby="media-order-notes">
      <h4 id="media-order-notes">Ghi chú nội bộ</h4>
      <p>
        Chỉ nhân viên nhìn thấy. Khách không bao giờ thấy ghi chú này. Ghi chú không sửa hoặc xóa
        được.
      </p>
      {loadError ? (
        <div role="alert" className="platform-admin__error">
          <p>{loadError}</p>
          <button
            type="button"
            className="platform-admin__ghost"
            onClick={() => setReload(reload + 1)}
          >
            Tải lại ghi chú
          </button>
        </div>
      ) : notes === null ? (
        <p role="status">Đang tải ghi chú...</p>
      ) : notes.length === 0 ? (
        <p>Chưa có ghi chú nào.</p>
      ) : (
        <ul className="platform-admin__notes">
          {notes.map((note) => (
            <li key={note.id}>
              <span>
                {when(note.created_at)} · nhân viên …{note.author.slice(-6)}
              </span>
              <p className="platform-admin__wrap-text platform-admin__note-text">{note.text}</p>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} aria-busy={sending}>
        <label htmlFor="media-order-note-text">Thêm ghi chú nội bộ</label>
        <textarea
          id="media-order-note-text"
          rows={3}
          maxLength={maxNoteChars}
          value={text}
          disabled={sending}
          aria-describedby="media-order-note-count"
          onChange={(event) => setText(event.target.value)}
        />
        <span id="media-order-note-count">
          {count}/{maxNoteChars} ký tự
        </span>
        <button type="submit" disabled={sending || !sendable}>
          {sending ? "Đang lưu…" : "Lưu ghi chú"}
        </button>
        {sendError ? (
          <p role="alert" className="platform-admin__error">
            {sendError}
          </p>
        ) : null}
      </form>
    </section>
  );
}
