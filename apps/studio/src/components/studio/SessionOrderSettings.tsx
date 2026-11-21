import { Copy } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../../api";
import {
  MISSING_QUANTITY_NOTE,
  NOT_SOLD_LABEL,
  autoEnableOnFirstCode,
  classifyError,
  codeErrors,
  hasSavedCode,
  orderOffNotice,
  afterPut,
  createSequencer,
  draftsFrom,
  normalizeCode,
  orderTrackingFlag,
  sampleComment,
  settingsAccess,
  settingsBody,
  viewerSyntaxCopyText,
  viewerSyntaxLines,
  type CodeDraft,
} from "../../features/order-tracking/adapter";
import type { OrderSettings } from "../../features/order-tracking/types";

const ON = orderTrackingFlag();

type Props = {
  tenantID: string;
  sessionID: string;
  // Changes when the saved product list changes, so the rows follow it.
  reloadKey?: string;
  // Live room: a collapsed section.
  compact?: boolean;
};

// Session setup for "Chốt qua comment": a code per product that viewers type ("Chốt A01 1").
// What may change comes ONLY from the server answer (editable + session_status); a role that may
// not write gets the API's 403 as a message. Flag off: renders nothing and calls nothing.
export function SessionOrderSettings(props: Props) {
  // A new tenant/session is a new form: nothing of the previous one (state, pending answers,
  // refetches) can reach it.
  return ON ? (
    <SessionOrderSettingsInner key={`${props.tenantID}|${props.sessionID}`} {...props} />
  ) : null;
}

function SessionOrderSettingsInner({ tenantID, sessionID, reloadKey = "", compact }: Props) {
  const [settings, setSettings] = useState<OrderSettings | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "hidden" | "failed">("loading");
  const [enabled, setEnabled] = useState(false);
  const [drafts, setDrafts] = useState<CodeDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "good" | "danger"; text: string } | null>(null);
  const [reload, setReload] = useState(0);
  // The viewer-syntax copy confirmation ("Đã sao chép"), shown for a few seconds per copy.
  const [syntaxCopied, setSyntaxCopied] = useState(false);
  // C2: the owner turned the switch off by hand this editing session — latched, so the
  // first-code auto-enable below never forces it back on (autoEnableOnFirstCode).
  const manualOffRef = useRef(false);
  // GET and PUT share one ticket line: an answer older than the newest request is dropped.
  const seq = useRef(createSequencer()).current;
  const getAbort = useRef<AbortController | null>(null);
  const syntaxCopiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const key = `${tenantID}|${sessionID}`;
  // The session this form shows; "" once unmounted, so late answers of a left session drop.
  const currentKey = useRef(key);
  currentKey.current = key;
  useEffect(() => {
    currentKey.current = key; // StrictMode re-runs effects after a simulated unmount
    return () => {
      currentKey.current = "";
    };
  }, [key]);
  useEffect(
    () => () => {
      if (syntaxCopiedTimer.current) clearTimeout(syntaxCopiedTimer.current);
    },
    [],
  );

  const adopt = (s: OrderSettings) => {
    setSettings(s);
    setEnabled(s.enabled);
    setDrafts(draftsFrom(s));
    setState("ready");
  };

  const fetchSettings = useCallback(() => {
    getAbort.current?.abort();
    const controller = new AbortController();
    getAbort.current = controller;
    const ticket = seq.next(`${tenantID}|${sessionID}`);
    api
      .getOrderSettings(tenantID, sessionID, controller.signal)
      .then((s) => {
        if (!controller.signal.aborted && seq.isLatest(ticket, currentKey.current)) adopt(s);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || !seq.isLatest(ticket, currentKey.current)) return;
        // Feature off on the API: hide the section instead of showing an error.
        setState(classifyError(error) === "disabled" ? "hidden" : "failed");
      });
  }, [tenantID, sessionID, seq]);

  useEffect(() => {
    setState("loading");
    fetchSettings();
    return () => getAbort.current?.abort();
  }, [fetchSettings, reloadKey, reload]);

  if (state === "hidden") return null;

  const access = settings ? settingsAccess(settings) : "closed";
  const canToggle = access !== "closed" && !busy;
  const canEditCodes = access === "codes" && !busy;
  const errors = codeErrors(drafts);
  const hasCode = drafts.some((d) => normalizeCode(d.code));
  // The viewer syntax block follows the SAVED codes only (settings.codes), never the draft rows
  // above: saved is what viewers can already type. No saved code = no block.
  const viewerSyntax = viewerSyntaxLines(settings?.codes ?? []);
  // The off guide follows the SAVED state too (C2): codes that are only being typed are not saved
  // yet, so with the switch off before a first save nothing has been lost — nothing to announce.
  const offNotice =
    state === "ready" && settings
      ? orderOffNotice(settings.enabled, hasSavedCode(settings.codes))
      : null;
  const dirty =
    settings !== null &&
    JSON.stringify(settingsBody(enabled, drafts)) !==
      JSON.stringify(settingsBody(settings.enabled, draftsFrom(settings)));

  const edit = (id: string, patch: Partial<CodeDraft>) => {
    const next = drafts.map((d) => (d.session_product_id === id ? { ...d, ...patch } : d));
    setDrafts(next);
    // C2: the first code this session ever gets flips the form's own switch on (the owner still
    // saves it). A session that already has saved codes keeps the owner's choice, and a
    // hand-turned-off switch stays off (manualOffRef) — autoEnableOnFirstCode decides all three.
    if (
      patch.code !== undefined &&
      autoEnableOnFirstCode(
        hasSavedCode(settings?.codes ?? []),
        next.some((d) => normalizeCode(d.code)),
        enabled,
        manualOffRef.current,
      )
    )
      setEnabled(true);
  };

  async function save() {
    setBusy(true);
    setMessage(null);
    const ticket = seq.next(key);
    try {
      const saved = await api.setOrderSettings(tenantID, sessionID, settingsBody(enabled, drafts));
      const next = afterPut(seq, ticket, currentKey.current);
      if (next === "drop") return;
      if (next === "adopt") adopt(saved);
      // A newer GET (product list changed) may have read the server before this PUT landed.
      else fetchSettings();
      setMessage({ tone: "good", text: "Đã lưu cài đặt chốt qua comment." });
    } catch (error) {
      if (ticket.key !== currentKey.current) return;
      const e = error as { status?: number; code?: string; message?: string };
      const text =
        e.code === "ORDER_TRACKING_LOCKED" || e.status === 409
          ? "Phiên đã đổi trạng thái nên phần này đã khóa. Cài đặt hiện tại đã được tải lại."
          : e.status === 403
            ? "Chỉ chủ hoặc quản trị viên không gian làm việc được đổi cài đặt này."
            : e.status === 400 && e.message
              ? e.message
              : "Chưa lưu được. Hãy thử lại.";
      setMessage({ tone: "danger", text });
      if (e.status === 409 || !seq.isLatest(ticket, currentKey.current)) fetchSettings();
    } finally {
      setBusy(false);
    }
  }

  async function copy(code: string) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(sampleComment(code));
      setMessage({ tone: "good", text: `Đã sao chép “${sampleComment(code)}”.` });
    } catch {
      setMessage({ tone: "danger", text: `Chưa sao chép được. Hãy gõ: ${sampleComment(code)}` });
    }
  }

  // The whole viewer syntax paragraph for chat. Same safe fallback as the per-code copy: without
  // the clipboard the message says what to do instead, nothing throws at the user.
  async function copyViewerSyntax() {
    const text = viewerSyntaxCopyText(settings?.codes ?? []);
    if (!text) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      setSyntaxCopied(true);
      if (syntaxCopiedTimer.current) clearTimeout(syntaxCopiedTimer.current);
      syntaxCopiedTimer.current = setTimeout(() => {
        syntaxCopiedTimer.current = null;
        setSyntaxCopied(false);
      }, 3000);
    } catch {
      setSyntaxCopied(false);
      setMessage({
        tone: "danger",
        text: "Chưa sao chép được đoạn cú pháp. Hãy chép từng dòng ví dụ bên trên.",
      });
    }
  }

  const body: ReactNode = (
    <>
      <label className="order-settings-switch">
        <span>
          <strong>Ghi nhận chốt qua comment</strong>
          <small>
            Đếm bình luận dạng “{sampleComment("A01")}”. {NOT_SOLD_LABEL}, không trừ kho.
          </small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          disabled={!canToggle || state !== "ready" || (!enabled && !hasCode)}
          onChange={(event) => {
            // A hand-turned-off switch latches: the form itself only ever flips the switch ON,
            // so any off transition is the owner's and stops auto-enables for this editing
            // session.
            if (!event.target.checked) manualOffRef.current = true;
            setEnabled(event.target.checked);
          }}
        />
      </label>
      {offNotice && <small>{offNotice}</small>}
      {state === "loading" && <small>Đang tải…</small>}
      {state === "failed" && (
        <small role="alert">
          Chưa tải được cài đặt chốt qua comment.{" "}
          <button type="button" onClick={() => setReload((n) => n + 1)}>
            Thử lại
          </button>
        </small>
      )}
      {state === "ready" && settings && (
        <>
          {access === "closed" ? (
            <small>Phiên đã kết thúc, không đổi được cài đặt chốt qua comment.</small>
          ) : access === "toggles" ? (
            <small>
              Phiên đang phát: mã đã khóa, chỉ bật/tắt ghi nhận và trạng thái còn nhận chốt được
              đổi.
            </small>
          ) : (
            <small>
              Mã 2-8 ký tự (chữ A-Z, số), bắt đầu bằng chữ. {MISSING_QUANTITY_NOTE}. Hãy đưa mã vào
              kịch bản để người dẫn AI đọc cho người xem.
            </small>
          )}
          {drafts.length === 0 && <small>Lưu danh sách sản phẩm trước để đặt mã.</small>}
          <ul className="order-settings-list">
            {drafts.map((d) => {
              const code = normalizeCode(d.code);
              const error = errors[d.session_product_id];
              const inputID = `order-code-${d.session_product_id}`;
              return (
                <li key={d.session_product_id}>
                  <label htmlFor={inputID}>{d.product_name || "Sản phẩm"}</label>
                  <div className="order-settings-row">
                    <input
                      id={inputID}
                      value={d.code}
                      maxLength={8}
                      placeholder="VD: A01"
                      autoCapitalize="characters"
                      spellCheck={false}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? `${inputID}-error` : undefined}
                      disabled={!canEditCodes}
                      onChange={(event) =>
                        edit(d.session_product_id, {
                          code: event.target.value.toUpperCase().replace(/\s/g, ""),
                        })
                      }
                    />
                    {code && !error && (
                      <>
                        <label className="order-settings-accepting">
                          <input
                            type="checkbox"
                            checked={d.accepting}
                            disabled={!canToggle}
                            onChange={(event) =>
                              edit(d.session_product_id, { accepting: event.target.checked })
                            }
                          />
                          Còn nhận chốt
                        </label>
                        <button
                          type="button"
                          aria-label={`Sao chép mẫu ${sampleComment(code)}`}
                          onClick={() => void copy(code)}
                        >
                          <Copy size={14} aria-hidden="true" /> {sampleComment(code)}
                        </button>
                      </>
                    )}
                  </div>
                  {error && (
                    <small id={`${inputID}-error`} className="order-settings-error">
                      {error}
                    </small>
                  )}
                </li>
              );
            })}
          </ul>
          {access !== "closed" && (
            <button
              type="button"
              className="studio-secondary-button"
              disabled={!dirty || busy || Object.keys(errors).length > 0 || (enabled && !hasCode)}
              onClick={() => void save()}
            >
              {dirty ? "Lưu cài đặt chốt qua comment" : "Đã lưu"}
            </button>
          )}
          {viewerSyntax.length > 0 && (
            <div className="order-settings-viewer-syntax" aria-label="Cú pháp cho người xem">
              <strong>Cú pháp cho người xem</strong>
              <ul className="order-settings-list">
                {viewerSyntax.map((l) => (
                  <li key={l.session_product_id}>
                    <code className="order-tracking-code">{l.example}</code>
                    <small>{l.name || "Sản phẩm"}</small>
                  </li>
                ))}
              </ul>
              <div className="order-settings-row">
                <button type="button" onClick={() => void copyViewerSyntax()}>
                  <Copy size={14} aria-hidden="true" /> Sao chép
                </button>
                {syntaxCopied && <small role="status">Đã sao chép</small>}
              </div>
            </div>
          )}
        </>
      )}
      {message && (
        <small className={`session-products-message ${message.tone}`} role="status">
          {message.text}
        </small>
      )}
    </>
  );

  return compact ? (
    // C2: neutral guidance no longer forces the box open — that treatment was for the old error.
    // The summary suffix ("· chưa bật") still shows the state at a glance in the live room.
    <details className="order-settings is-compact">
      <summary>Cài đặt chốt qua comment{offNotice ? " · chưa bật" : ""}</summary>
      {body}
    </details>
  ) : (
    <div className="order-settings" aria-label="Chốt qua comment">
      {body}
    </div>
  );
}
