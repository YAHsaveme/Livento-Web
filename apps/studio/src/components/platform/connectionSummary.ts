import type { PlatformIntegrationStatus } from "../../types.ts";

export function connectedPlatformCount(items: PlatformIntegrationStatus[]) {
  return items.filter((item) => item.active_connection_count > 0).length;
}

export function platformLiveReady(item: PlatformIntegrationStatus) {
  return (
    item.platform?.id === "facebook" &&
    item.active_connection_count > 0 &&
    item.configured &&
    item.partner_approved &&
    item.live_control_available === true
  );
}
