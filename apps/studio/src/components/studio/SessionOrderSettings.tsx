import { Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../api";
import {
  MISSING_QUANTITY_NOTE,
  NOT_SOLD_LABEL,
  classifyError,
  codeErrors,
  draftsFrom,
  normalizeCode,
  orderTrackingFlag,
  sampleComment,
  settingsBody,
  settingsClosed,
  type CodeDraft,
} from "../../features/order-tracking/adapter";
import type { OrderSettings } from "../../features/order-tracking/types";

const ON = orderTrackingFlag();

// Session setup for "Chốt qua comment": a code per product that viewers type ("Chốt A01 1").
// Flag off: renders nothing and calls nothing.
export function SessionOrderSettings(props: {
  tenantID: string;
  sessionID: string;
  canEdit: boolean;
  // Changes when the saved product list changes, so the rows follow it.
  reloadKey: string;
}) {
  return ON ? <SessionOrderSettingsInner {...props} /> : null;
}

function SessionOrderSettingsInner({
  tenantID,
  sessionID,
  canEdit,
  reloadKey,
}: {
  tenantID: string;
  sessionID: string;
  canEdit: boolean;
  reloadKey: string;
}) {
  const [settings, setSettings] = useState<OrderSettings | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "hidden" | "failed">("loading");
  const [enabled, setEnabled] = useState(false);
  const [drafts, setDrafts] = useState<CodeDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "good" | "danger"; text: string } | null>(null);
  const [reload, setReload] = useState(0);

  const adopt = (s: OrderSettings) => {
    setSettings(s);
    setEnabled(s.enabled);
    setDrafts(draftsFrom(s));
    setState("ready");
  };

  useEffect(() => {
    const controller = new AbortController();
    setState("loading");
    api
      .getOrderSettings(tenantID, sessionID, controller.signal)
      .then((s) => !controller.signal.aborted && adopt(s))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        // Feature off on the API: hide the section instead of showing an error.
        setState(classifyError(error) === "disabled" ? "hidden" : "failed");
      });
    return () => controller.abort();
  }, [tenantID, sessionID, reloadKey, reload]);

  if (state === "hidden") return null;

  const closed = settings ? settingsClosed(settings) : false;
  const codesLocked = !settings?.editable;
  const canChange = canEdit && !closed && !busy;
  const errors = codeErrors(drafts);
  const hasCode = drafts.some((d) => normalizeCode(d.code));
  const dirty =
    settings !== null &&
    JSON.stringify(settingsBody(enabled, drafts)) !==
      JSON.stringify(settingsBody(settings.enabled, draftsFrom(settings)));

  const edit = (id: string, patch: Partial<CodeDraft>) =>
    setDrafts((list) => list.map((d) => (d.session_product_id === id ? { ...d, ...patch } : d)));

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      adopt(await api.setOrderSettings(tenantID, sessionID, settingsBody(enabled, drafts)));
      setMessage({ tone: "good", text: "Đã lưu cài đặt chốt qua comment." });
    } catch (error) {
      const e = error as { status?: number; code?: string; message?: string };
      const text =
        e.code === "ORDER_TRACKING_LOCKED" || e.status === 409
          ? "Phiên đã bắt đầu nên mã đã khóa. Mình tải lại cài đặt hiện tại."
          : e.status === 403
            ? "Chỉ chủ hoặc quản trị viên workspace được đổi cài đặt này."
            : e.status === 400 && e.message
              ? e.message
              : "Chưa lưu được. Hãy thử lại.";
      setMessage({ tone: "danger", text });
      if (e.status === 409) setReload((n) => n + 1);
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

  return (
    <div className="order-settings" aria-label="Chốt qua comment">
      <label className="order-settings-switch">
        <span>
          <strong>Chốt qua comment</strong>
          <small>
            Đếm bình luận dạng “{sampleComment("A01")}”. {NOT_SOLD_LABEL}, không trừ kho.
          </small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          disabled={!canChange || state !== "ready" || (!enabled && !hasCode)}
          onChange={(event) => setEnabled(event.target.checked)}
        />
      </label>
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
          {closed ? (
            <small>Phiên đã kết thúc, không đổi được cài đặt chốt qua comment.</small>
          ) : codesLocked ? (
            <small>
              Phiên đang phát: mã đã khóa, chỉ bật/tắt ghi nhận và trạng thái còn hàng được đổi.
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
                      disabled={!canChange || codesLocked}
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
                            disabled={!canChange}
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
          {canEdit && !closed && (
            <button
              type="button"
              className="studio-secondary-button"
              disabled={!dirty || busy || Object.keys(errors).length > 0 || (enabled && !hasCode)}
              onClick={() => void save()}
            >
              {dirty ? "Lưu cài đặt chốt qua comment" : "Đã lưu"}
            </button>
          )}
        </>
      )}
      {message && (
        <small className={`session-products-message ${message.tone}`} role="status">
          {message.text}
        </small>
      )}
    </div>
  );
}
