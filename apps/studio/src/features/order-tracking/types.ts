// "Chốt qua comment": counts of close-intents read from live comments. Never a sale, never stock,
// never revenue. Shapes follow ORDER_TRACKING_API_CONTRACT_2026-11-01.md.

export type CountMode = "people" | "comments";
export type CoverageState = "not_started" | "paused" | "live" | "draining" | "complete";

export interface OrderCodeRow {
  code: string;
  product_name: string;
  // people mode: distinct people; comments mode: recorded comments (the API sends one or the other).
  count: number;
  quantity: number;
  needs_info: number;
  needs_review: number;
  accepting: boolean;
}

export interface OrderTracking {
  enabled: boolean;
  count_mode: CountMode;
  primary_count: number;
  quantity_total: number;
  // Additive in the contract: null = not sent = unknown (never shown as 0).
  needs_info_total: number | null;
  needs_review_total: number | null;
  per_code: OrderCodeRow[];
  coverage: {
    state: CoverageState;
    tracking_started_at: string | null;
    last_recorded_at: string | null;
    expires_at: string | null;
  };
  watermark: number;
  read_at: string;
}

export interface OrderSettingsProduct {
  session_product_id: string;
  product_id: string;
  product_name: string;
}

export interface OrderSettingsCode extends OrderSettingsProduct {
  code: string;
  accepting: boolean;
}

export interface OrderSettings {
  enabled: boolean;
  editable: boolean;
  session_status: string;
  tracking_started_at: string | null;
  expires_at: string | null;
  codes: OrderSettingsCode[];
  products: OrderSettingsProduct[];
}

export interface OrderSettingsBody {
  enabled: boolean;
  codes: Array<{ session_product_id: string; code: string; accepting: boolean }>;
}
