// Local fixture: renders production callbacks with stubbed APIs, never calls a provider.
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, ApiError } from "../../src/api";
import { TikTokOAuthCallbackPage } from "../../src/site/tiktok/TikTokOAuthCallbackPage";
import { PlatformOAuthCallbackPage } from "../../src/site/platform/PlatformOAuthCallbackPage";
import { rememberTikTokOAuthTenant } from "../../src/site/tiktok/oauthStorage";
import { rememberPlatformOAuthRequest } from "../../src/site/platform/oauthStorage";
import "../../src/styles.scss";
import "../../src/site/site.scss";
function Fixture() {
  const [scenario, setScenario] = useState("");
  const [calls, setCalls] = useState(0);
  const [generation, setGeneration] = useState(0);
  function start(next: string) {
    const key = `${next}-${generation + 1}`;
    const expected = next.includes("mismatch") ? "different-state" : key;
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}?code=fixture-code&state=${key}`,
    );
    rememberTikTokOAuthTenant("fixture-tenant", expected);
    rememberPlatformOAuthRequest("fixture-tenant", "tiktok_shop", expected);
    api.refreshSession = async () => !next.includes("guest");
    const exchange = async () => {
      setCalls((value) => value + 1);
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (next.includes("seller-required"))
        throw new ApiError("seller authorization", "PLATFORM_AUTHORIZATION_REQUIRED", 409);
      if (next.includes("error")) throw new ApiError("used", "OAUTH_STATE_UNAVAILABLE", 400);
    };
    api.exchangeTikTokAuthorizationCode = async () => {
      await exchange();
      return {
        connection: {
          id: "fixture",
          tenant_id: "fixture-tenant",
          platform: "tiktok",
          external_account_id: "fixture",
          account_name: "Cửa hàng kiểm thử",
          status: "active",
          created_at: "",
          updated_at: "",
        },
        profile: {
          connection_id: "fixture",
          open_id: "fixture",
          union_id: "",
          display_name: "Cửa hàng kiểm thử",
          avatar_url: "",
        },
      };
    };
    api.exchangePlatformAuthorizationCode = async () => {
      await exchange();
      return {
        platform: "tiktok_shop",
        connections: [
          {
            id: "fixture",
            tenant_id: "fixture-tenant",
            platform: "tiktok_shop",
            external_account_id: "fixture",
            account_name: "Cửa hàng kiểm thử",
            status: "active",
            created_at: "",
            updated_at: "",
          },
        ],
      };
    };
    setCalls(0);
    setGeneration((value) => value + 1);
    setScenario(next);
  }
  return (
    <>
      <aside style={{ padding: 12 }}>
        <p>Kiểm thử cục bộ; số lần đổi mã: {calls}</p>
        {[
          "tiktok-success",
          "tiktok-error",
          "tiktok-mismatch",
          "tiktok-guest",
          "shop-success",
          "shop-error",
          "shop-seller-required",
          "shop-mismatch",
        ].map((item) => (
          <button key={item} onClick={() => start(item)}>
            {item}
          </button>
        ))}
      </aside>
      {scenario && (
        <StrictMode key={generation}>
          {scenario.startsWith("shop") ? (
            <PlatformOAuthCallbackPage />
          ) : (
            <TikTokOAuthCallbackPage />
          )}
        </StrictMode>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
