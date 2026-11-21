import type { PlatformOAuthConnection } from "../../types";
import { facebookConnectionStatus } from "./connectionStatus";
import "./FacebookConnectionDetails.scss";

export function FacebookConnectionDetails({ connection }: { connection: PlatformOAuthConnection }) {
  const status = facebookConnectionStatus(connection);
  return (
    <span
      className="facebook-connection-details"
      data-access-mode={connection.facebook_comment_access?.mode}
    >
      <small>Trang Facebook · {connection.external_account_id}</small>
      <small>{status.mode}</small>
      <small>{status.message}</small>
    </span>
  );
}
