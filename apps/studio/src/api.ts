import { ApiTransport } from "./api/transport";
import { createWorkspacesApi } from "./api/workspaces";
import { createHostsApi } from "./api/hosts";
import { createProductsApi } from "./api/products";
import { createStreamsApi } from "./api/streams";
import { createMediaApi } from "./api/media";
import { createBroadcastApi } from "./api/broadcast";
import { createRuntimeApi } from "./api/runtime";
import { createVoicesApi } from "./api/voices";
import { createAvatarsApi } from "./api/avatars";
import { createTikTokContentApi } from "./api/tiktok-content";
import { createPlatformsApi } from "./api/platforms";
import { createModerationApi } from "./api/moderation";
import { createBudgetApi } from "./api/budget";
import { createLiveCreditsApi } from "./api/liveCredits";
import { createWalletApi } from "./api/wallet";
import { createMerchantOutcomesApi } from "./api/merchantOutcomes";
import { createOrderTrackingApi } from "./api/orderTracking";
import { createMediaOrdersApi } from "./api/mediaOrders";
import { createProductIntakeApi } from "./api/productIntake";
import { createAvatarConnectionsApi } from "./api/avatarConnections";
import { createAnalyticsApi } from "./api/analytics";
import { createCustomerProfileApi } from "./api/customerProfile";
import { createCustomerFeedbackApi } from "./api/customerFeedback";
export { ApiError } from "./api/errors";
export type { AIRuntimeScriptSetBindingResponse } from "./api/transport";

export interface LiventoApi
  extends
    ReturnType<typeof createWorkspacesApi>,
    ReturnType<typeof createHostsApi>,
    ReturnType<typeof createProductsApi>,
    ReturnType<typeof createStreamsApi>,
    ReturnType<typeof createMediaApi>,
    ReturnType<typeof createBroadcastApi>,
    ReturnType<typeof createRuntimeApi>,
    ReturnType<typeof createVoicesApi>,
    ReturnType<typeof createAvatarsApi>,
    ReturnType<typeof createPlatformsApi>,
    ReturnType<typeof createTikTokContentApi>,
    ReturnType<typeof createModerationApi>,
    ReturnType<typeof createBudgetApi>,
    ReturnType<typeof createLiveCreditsApi>,
    ReturnType<typeof createWalletApi>,
    ReturnType<typeof createMerchantOutcomesApi>,
    ReturnType<typeof createOrderTrackingApi>,
    ReturnType<typeof createMediaOrdersApi>,
    ReturnType<typeof createProductIntakeApi>,
    ReturnType<typeof createAvatarConnectionsApi>,
    ReturnType<typeof createAnalyticsApi>,
    ReturnType<typeof createCustomerProfileApi>,
    ReturnType<typeof createCustomerFeedbackApi> {}
export class LiventoApi extends ApiTransport {
  constructor(baseURL?: string) {
    super(baseURL);
    Object.assign(
      this,
      createWorkspacesApi(this),
      createHostsApi(this),
      createProductsApi(this),
      createStreamsApi(this),
      createMediaApi(this),
      createBroadcastApi(this),
      createRuntimeApi(this),
      createVoicesApi(this),
      createAvatarsApi(this),
      createPlatformsApi(this),
      createTikTokContentApi(this),
      createModerationApi(this),
      createBudgetApi(this),
      createLiveCreditsApi(this),
      createWalletApi(this),
      createMerchantOutcomesApi(this),
      createOrderTrackingApi(this),
      createMediaOrdersApi(this),
      createProductIntakeApi(this),
      createAvatarConnectionsApi(this),
      createAnalyticsApi(this),
      createCustomerProfileApi(this),
      createCustomerFeedbackApi(this),
    );
  }
}

export const api = new LiventoApi();
