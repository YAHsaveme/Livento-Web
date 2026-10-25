import { api } from "../../api";
import { FOLLOW_FLAG_ON, createLiveFollow } from "./liveFollow.ts";

// One controller for the Studio screen. With the flag off it is null: no request, no UI.
export const liveFollowInstance = FOLLOW_FLAG_ON
  ? createLiveFollow({
      fetchSnapshot: (tenantID, sessionID, signal) =>
        api.getLiveFollowSnapshot(tenantID, sessionID, signal),
    })
  : null;
