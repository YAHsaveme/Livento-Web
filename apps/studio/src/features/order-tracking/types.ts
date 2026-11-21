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

// "Ai đã chốt": who closed, for the shop team. author_name/author_id/profile_url are personal data:
// never logged, never put in an error message.
export interface OrderCloser {
  id: string;
  platform: string;
  author_id: string | null;
  author_name: string | null;
  author_hidden: boolean;
  code: string;
  product_name: string;
  quantity: number;
  closed_at: string;
  comment_url: string | null;
  // The words the viewer wrote; null for rows saved before the API kept them.
  comment_text: string | null;
  // Seconds from the start of the Facebook video to the comment (the 0:24 on the replay); null when unknown.
  video_offset_seconds: number | null;
  profile_url: string | null;
}

export interface OrderClosersSummary {
  closings: number;
  hidden: number;
  distinct_people: number;
  quantity_total: number;
  hidden_rate: number;
}

export interface OrderClosers {
  closers: OrderCloser[];
  summary: OrderClosersSummary;
  truncated: boolean;
  retention_days: number;
}
