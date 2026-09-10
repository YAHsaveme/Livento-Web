import { useEffect, useMemo, useState } from "react";
import { Cable, Copy, KeyRound, MessageSquareText, ShieldCheck, Trash2, X } from "lucide-react";
import type { CommentRelayGrant, CreatedCommentRelayGrant } from "../../types";

type RelaySource = "tiktok_studio_companion" | "obs_companion" | "desktop_companion";

const sourceOptions: Array<{ id: RelaySource; label: string; grantLabel: string }> = [
  { id: "tiktok_studio_companion", label: "TikTok Studio", grantLabel: "Bình luận TikTok Studio" },
  { id: "obs_companion", label: "OBS Studio", grantLabel: "Bình luận OBS Studio" },
  { id: "desktop_companion", label: "Ứng dụng khác", grantLabel: "Bình luận ứng dụng máy tính" },
];

export function StudioCommentRelayPanel({
  sessionID,
  grants,
  ingestURL,
  canOperate,
  busyAction,
  onCreate,
  onRevoke,
}: {
  sessionID: string;
  grants: CommentRelayGrant[];
  ingestURL: string;
  canOperate: boolean;
  busyAction: string | null;
  onCreate: (label: string, expiresInMinutes: number) => Promise<CreatedCommentRelayGrant | null>;
  onRevoke: (grantID: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<RelaySource>("tiktok_studio_companion");
  const [created, setCreated] = useState<CreatedCommentRelayGrant | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmRevokeID, setConfirmRevokeID] = useState("");
  const activeGrants = useMemo(
    () =>
      grants.filter((item) => !item.revoked_at && new Date(item.expires_at).getTime() > Date.now()),
    [grants],
  );
  const pairingConfig = created
    ? JSON.stringify(
        {
          endpoint: ingestURL,
          authorization: `Bearer ${created.token}`,
          source,
        },
        null,
        2,
      )
    : "";

  useEffect(() => {
    setCreated(null);
    setCopied(false);
    setConfirmRevokeID("");
    setOpen(false);
  }, [sessionID]);

  useEffect(() => {
    if (!confirmRevokeID) return;
    const timer = window.setTimeout(() => setConfirmRevokeID(""), 5000);
    return () => window.clearTimeout(timer);
  }, [confirmRevokeID]);

  async function createGrant() {
    const selected = sourceOptions.find((item) => item.id === source) || sourceOptions[0];
    const result = await onCreate(selected.grantLabel, 240);
    if (!result) return;
    setCreated(result);
    setCopied(false);
  }

  async function copyPairingConfig() {
    if (!pairingConfig) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(pairingConfig);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt(
        "Sao chép cấu hình này vào ứng dụng companion LIVENTO. Không chia sẻ mã kết nối.",
        pairingConfig,
      );
    }
  }

  async function revokeGrant(grantID: string) {
    if (confirmRevokeID !== grantID) {
      setConfirmRevokeID(grantID);
      return;
    }
    if (await onRevoke(grantID)) {
      if (created?.grant.id === grantID) setCreated(null);
      setConfirmRevokeID("");
    }
  }

  return (
    <section className={`studio-comment-relay${open ? " is-open" : ""}`}>
      <button
        type="button"
        className="studio-secondary-button"
        onClick={() => setOpen((value) => !value)}
        disabled={!canOperate}
        aria-expanded={open}
      >
        <MessageSquareText size={16} /> Kết nối bình luận máy tính
      </button>

      {open && (
        <div className="studio-comment-relay-card">
          <header>
            <span>
              <Cable size={18} />
            </span>
            <div>
              <strong>Nhận bình luận khi phát bằng phần mềm máy tính</strong>
              <p>
                Dùng companion LIVENTO với TikTok Studio hoặc OBS. LIVENTO không đọc hay chụp màn
                hình của bạn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng kết nối bình luận"
            >
              <X size={17} />
            </button>
          </header>

          {created ? (
            <div className="studio-comment-relay-secret" role="status">
              <div>
                <KeyRound size={18} />
                <span>
                  <strong>Mã đã tạo và chỉ hiển thị lần này</strong>
                  <small>Hết hạn {formatDateTime(created.grant.expires_at)}</small>
                </span>
              </div>
              <input
                type="password"
                readOnly
                value={created.token}
                aria-label="Mã kết nối bình luận tạm thời"
              />
              <button type="button" onClick={copyPairingConfig}>
                <Copy size={16} /> {copied ? "Đã sao chép cấu hình" : "Sao chép cấu hình"}
              </button>
              <p>
                Chỉ dán cấu hình vào companion LIVENTO trên máy đang phát. Thu hồi ngay nếu mã bị
                lộ.
              </p>
            </div>
          ) : (
            <div className="studio-comment-relay-create">
              <label htmlFor="studio-comment-relay-source">Bạn đang phát bằng</label>
              <select
                id="studio-comment-relay-source"
                value={source}
                onChange={(event) => setSource(event.target.value as RelaySource)}
              >
                {sourceOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={createGrant}
                disabled={Boolean(busyAction) || activeGrants.length >= 3}
              >
                <KeyRound size={16} />{" "}
                {busyAction === "comment-relay-create" ? "Đang tạo mã" : "Tạo mã kết nối 4 giờ"}
              </button>
            </div>
          )}

          <div className="studio-comment-relay-list">
            <div>
              <strong>Kết nối của phiên này</strong>
              <span>{activeGrants.length}/3 đang hoạt động</span>
            </div>
            {grants.length === 0 ? (
              <p>Chưa có ứng dụng máy tính nào được cấp quyền nhận bình luận.</p>
            ) : (
              grants.slice(0, 5).map((grant) => {
                const state = relayGrantState(grant);
                return (
                  <article key={grant.id} className={`is-${state.tone}`}>
                    <span>
                      <ShieldCheck size={16} />
                    </span>
                    <div>
                      <strong>{grant.label}</strong>
                      <small>
                        {state.label} · {grant.message_count} bình luận
                      </small>
                    </div>
                    {!grant.revoked_at && state.tone !== "muted" && (
                      <button
                        type="button"
                        className={confirmRevokeID === grant.id ? "is-confirming" : ""}
                        onClick={() => void revokeGrant(grant.id)}
                        disabled={busyAction === `comment-relay-revoke-${grant.id}`}
                        aria-label={
                          confirmRevokeID === grant.id
                            ? `Xác nhận thu hồi ${grant.label}`
                            : `Thu hồi ${grant.label}`
                        }
                      >
                        <Trash2 size={16} />
                        <span>{confirmRevokeID === grant.id ? "Xác nhận" : ""}</span>
                      </button>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function relayGrantState(grant: CommentRelayGrant) {
  if (grant.revoked_at) return { label: "Đã thu hồi", tone: "muted" } as const;
  if (new Date(grant.expires_at).getTime() <= Date.now())
    return { label: "Đã hết hạn", tone: "muted" } as const;
  if (grant.last_message_at)
    return {
      label: `Nhận gần nhất ${formatDateTime(grant.last_message_at)}`,
      tone: "good",
    } as const;
  return { label: `Hết hạn ${formatDateTime(grant.expires_at)}`, tone: "ready" } as const;
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "không xác định";
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
}
