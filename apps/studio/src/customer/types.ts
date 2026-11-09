export interface ServicePlan {
  credit_validity_seconds?: number | null;
  id: string;
  code: string;
  name: string;
  description: string;
  amount_vnd: number;
  original_amount_vnd: number;
  monthly_equivalent_vnd?: number;
  discount_amount_vnd: number;
  discount_percent: number;
  billing_period_months: number;
  billing_period_unit: "trial" | "day" | "month";
  billing_period_count: number;
  features: string[];
  benefit_groups: PlanBenefitGroup[];
  entitlements: Record<string, boolean | number | string>;
  badge: string;
  value_note: string;
  cta_label: string;
  catalog_version: number;
  featured: boolean;
  checkout_enabled: boolean;
  /** Live minutes a purchase delivers (0 when none). */
  live_minutes?: number;
  /** Deprecated API alias of live_minutes; read through planLiveMinutes, never directly. */
  live_credit_minutes?: number;
  /** Photo units (lượt tạo ảnh) a purchase delivers; 1 unit = 1 lượt. */
  photo_units?: number;
  /** Video units (lượt tạo video) a purchase delivers. Never exchangeable with photo units. */
  video_units?: number;
  /** "plan" is a fixed bundle of the three wallets; "topup" is the older minutes-only pack. */
  product_kind?: "plan" | "topup";
}

export interface PlanBenefitGroup {
  title: string;
  items: string[];
}

export interface PlanEntitlementDefinition {
  key: string;
  group_key: string;
  label: string;
  description: string;
  value_type: "boolean" | "integer" | "string";
  unit: string;
  enforcement_mode: "catalog" | "quota" | "configuration" | "provider";
}

export interface PlanCatalog {
  plans: ServicePlan[];
  entitlements: PlanEntitlementDefinition[];
}

export interface Subscription {
  id?: string;
  tenant_id: string;
  plan_code: string;
  plan_catalog_version: number;
  status: "active" | "past_due" | "cancelled" | "expired";
  current_period_start?: string;
  current_period_end?: string;
  provider: string;
  plan_snapshot: Record<string, unknown>;
  entitlements_snapshot: Record<string, boolean | number | string>;
  updated_at: string;
}

export interface InquiryInput {
  full_name: string;
  email: string;
  phone: string;
  company: string;
  topic: string;
  message: string;
  source: "website" | "pricing" | "chat";
}

export interface Inquiry extends InquiryInput {
  id: string;
  status: string;
  created_at: string;
}

export interface SupportMessage {
  id: string;
  conversation_id: string;
  role: "customer" | "assistant" | "agent" | "system";
  content: string;
  created_at: string;
}

export interface SupportSession {
  conversation_id: string;
  access_token?: string;
  messages: SupportMessage[];
  human_handoff_required: boolean;
}

export type PaymentProvider = "momo" | "payos";

export interface CheckoutSession {
  order_id: string;
  provider: PaymentProvider;
  checkout_url: string;
  amount_vnd: number;
  currency: "VND";
  expires_at: string;
}

export interface PaymentOrder {
  credit_validity_seconds?: number | null;
  id: string;
  tenant_id: string;
  plan_code: string;
  provider: PaymentProvider;
  amount_vnd: number;
  currency: "VND";
  status: "pending" | "paid" | "failed" | "cancelled" | "expired";
  paid_at?: string;
  created_at: string;
  /** Credit this order delivers, frozen at checkout (milliseconds; shown to customers as minutes). */
  credit_grant_ms: number;
  /** Photo and video units this order delivers, frozen at checkout like credit_grant_ms. Absent on older orders. */
  photo_units?: number;
  video_units?: number;
  credit_grant_status: "none" | "pending" | "granted" | "failed";
  credit_granted_at?: string;
}
