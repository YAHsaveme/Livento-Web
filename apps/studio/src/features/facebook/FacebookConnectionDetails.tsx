import type { PlatformOAuthConnection } from "../../types";
import { facebookConnectionStatus } from "./connectionStatus";
import "./FacebookConnectionDetails.scss";

export function FacebookConnectionDetails({ connection }: { connection: PlatformOAuthConnection }) {
  const status = facebookConnectionStatus(connection);
  return (
    <span className="facebook-connection-details">
      <small>Trang Facebook · {connection.external_account_id}</small>
      <small>Chế độ truy cập: {status.mode}</small>
      <small>{status.message}</small>
    </span>
  );
}
