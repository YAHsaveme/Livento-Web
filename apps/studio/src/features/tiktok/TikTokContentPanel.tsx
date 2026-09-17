import { useEffect, useState } from "react";
import { FileVideo, KeyRound, RefreshCw } from "lucide-react";
import { api } from "../../api";
import { ActionButton, EmptyState, Panel } from "../../components/common";
import type { PlatformOAuthConnection } from "../../types";
import { rememberTikTokOAuthTenant } from "../../site/tiktok/oauthStorage";
import { isTrustedOAuthURL } from "../studio-actions/support";
import type { TikTokCreatorInfo, TikTokProfile, TikTokReadiness } from "./types";
import { TikTokVideoComposer } from "./TikTokVideoComposer";
import { TikTokWebhookActivityPanel } from "./TikTokWebhookActivityPanel";
import { TikTokVideoLibrary } from "./TikTokVideoLibrary";
import { tikTokPermissionScopes } from "./display-rules";
import { TikTokPublicationHistory } from "./TikTokPublicationHistory";
import "./tiktok-publishing.scss";

export function TikTokContentPanel({
  tenantID,
  connections,
  canOperate,
}: {
  tenantID: string;
  connections: PlatformOAuthConnection[];
  canOperate: boolean;
}) {
  const accounts = connections.filter(
    (item) => item.tenant_id === tenantID && item.platform === "tiktok",
  );
  const [selectedID, setSelectedID] = useState("");
  const account = accounts.find((item) => item.id === selectedID) || accounts[0];
  return (
    <Panel title="Nội dung TikTok" icon={FileVideo}>
      <div className="tiktok-publishing">
        {accounts.length > 1 && (
          <label className="tiktok-publishing__account-select">
            Tài khoản nhận bài đăng
            <select
              value={account?.id || ""}
              onChange={(event) => setSelectedID(event.target.value)}
            >
              {accounts.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.account_name || item.external_account_id}
                </option>
              ))}
            </select>
          </label>
        )}
        {account ? (
          <TikTokAccount
            key={`${tenantID}:${account.id}:${account.status}:${canOperate}`}
            tenantID={tenantID}
            account={account}
            canOperate={canOperate}
          />
        ) : (
          <EmptyState
            icon={KeyRound}
            title="Kết nối tài khoản TikTok"
            text="Sau khi kết nối tài khoản ở phía trên, bạn có thể cấp quyền và chuẩn bị video tại đây."
          />
        )}
      </div>
    </Panel>
  );
}

function TikTokAccount({
  tenantID,
  account,
  canOperate,
}: {
  tenantID: string;
  account: PlatformOAuthConnection;
  canOperate: boolean;
}) {
  const [readiness, setReadiness] = useState<TikTokReadiness | null>(null);
  const [profile, setProfile] = useState<TikTokProfile | null>(null);
  const [creator, setCreator] = useState<TikTokCreatorInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [profileError, setProfileError] = useState("");
  const [version, setVersion] = useState(0);
  const [composing, setComposing] = useState(false);
  const [authorizing, setAuthorizing] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setProfileError("");
    setReadiness(null);
    setCreator(null);
    setProfile(null);
    async function load() {
      const [readyResult, profileResult] = await Promise.allSettled([
        api.getTikTokReadiness(tenantID, account.id),
        account.status === "active"
          ? api.getTikTokProfile(tenantID, account.id)
          : Promise.resolve(null),
      ]);
      if (!active) return;
      if (profileResult.status === "fulfilled") setProfile(profileResult.value);
      else setProfileError("Chưa tải được hồ sơ mới nhất từ TikTok.");
      if (readyResult.status === "rejected") {
        setError("Chưa kiểm tra được quyền của tài khoản TikTok. Hãy tải lại.");
        setLoading(false);
        return;
      }
      setReadiness(readyResult.value);
      if (composing && canOperate && readyResult.value.can_publish_direct_post) {
        try {
          const info = await api.getTikTokCreatorInfo(tenantID, account.id);
          if (active) setCreator(info);
        } catch {
          if (active)
            setError(
              "TikTok chưa cho phép chuẩn bị bài đăng lúc này. Kiểm tra quyền tài khoản hoặc thử lại sau.",
            );
        }
      }
      if (active) setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, [tenantID, account.id, account.status, composing, canOperate, version]);

  async function authorizePosting(scope: "video.list" | "video.publish" = "video.publish") {
    if (!canOperate || authorizing) return;
    setAuthorizing(true);
    setError("");
    try {
      const result = await api.buildTikTokAuthorizationURL(
        tenantID,
        undefined,
        tikTokPermissionScopes(readiness?.content_posting.granted_scopes || [], scope),
      );
      if (!isTrustedOAuthURL(result.authorization_url, "tiktok"))
        throw new Error("Untrusted OAuth URL");
      rememberTikTokOAuthTenant(tenantID, result.state);
      window.location.assign(result.authorization_url);
    } catch {
      setError(
        "Chưa mở được trang cấp quyền TikTok. Hãy kiểm tra cấu hình ứng dụng với đội LIVENTO.",
      );
      setAuthorizing(false);
    }
  }

  return (
    <>
      <div className="tiktok-publishing__account">
        <div>
          <strong>
            {creator?.creator_nickname ||
              profile?.display_name ||
              account.account_name ||
              "Tài khoản TikTok"}
          </strong>
          {creator?.creator_username && <span>@{creator.creator_username}</span>}
          <p>
            {account.status === "active" ? "Tài khoản đã kết nối" : "Tài khoản cần kết nối lại"}
          </p>
        </div>
        <ActionButton
          icon={RefreshCw}
          label="Kiểm tra quyền"
          busy={loading}
          onClick={() => setVersion((value) => value + 1)}
          variant="secondary"
        />
      </div>
      {profileError && <p className="policy-copy">{profileError}</p>}
      {error && (
        <p className="tiktok-publishing__error" role="alert">
          {error}
        </p>
      )}
      {loading && <p role="status">Đang tải thông tin mới nhất từ TikTok…</p>}
      {!loading && readiness && (
        <TikTokWebhookActivityPanel
          tenantID={tenantID}
          connectionID={account.id}
          initialActivity={readiness.webhook_activity}
        />
      )}
      {!loading && readiness && (
        <TikTokVideoLibrary
          tenantID={tenantID}
          connectionID={account.id}
          canRead={Boolean(readiness.can_read_public_videos)}
          canAuthorize={canOperate && readiness.can_connect_account}
          authorizing={authorizing}
          onAuthorize={() => void authorizePosting("video.list")}
        />
      )}
      <TikTokPublicationHistory
        tenantID={tenantID}
        connectionID={account.id}
        canOperate={canOperate && account.status === "active"}
      />
      {!canOperate && (
        <p>
          Bạn có quyền xem kết nối. Chủ doanh nghiệp hoặc quản trị viên có thể cấp quyền và đăng
          video.
        </p>
      )}
      {!loading && readiness && canOperate && !readiness.can_publish_direct_post && (
        <div className="tiktok-publishing__notice">
          <strong>
            {readiness.can_connect_account
              ? "Cần cấp quyền đăng video"
              : "Ứng dụng chưa sẵn sàng kết nối TikTok"}
          </strong>
          <p>
            {readiness.can_connect_account
              ? "Mở TikTok để chọn tài khoản và cấp quyền đăng nội dung. Quyền phát livestream được kiểm tra riêng khi thiết lập phiên live."
              : "Đội LIVENTO cần hoàn tất cấu hình ứng dụng TikTok trước khi bạn sử dụng chức năng này."}
          </p>
          {readiness.can_connect_account && (
            <ActionButton
              icon={KeyRound}
              label="Cấp quyền đăng video trên TikTok"
              busy={authorizing}
              onClick={() => void authorizePosting()}
            />
          )}
        </div>
      )}
      {!loading && readiness?.can_publish_direct_post && canOperate && !composing && (
        <div className="tiktok-publishing__notice">
          <p>
            Chuẩn bị video từ thư viện, chọn người xem và xác nhận trước khi đăng lên tài khoản này.
          </p>
          <ActionButton
            icon={FileVideo}
            label="Chuẩn bị video để đăng"
            onClick={() => setComposing(true)}
          />
        </div>
      )}
      {!loading && creator && canOperate && (
        <TikTokVideoComposer
          key={version}
          tenantID={tenantID}
          connectionID={account.id}
          creator={creator}
          canOperate={canOperate}
        />
      )}
    </>
  );
}
