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
  /** Live minutes a purchase delivers; absent when the plan carries no credit. */
  live_credit_minutes?: number;
  /** "plan" is a subscription period, "topup" is credit minutes only (never changes the plan). */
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

export type PaymentProvider = string;

export interface PaymentProviderCapability {
  id: string;
  display_label: string;
  enabled: boolean;
  checkout_available: boolean;
  unavailable_reason?: string;
  checkout_host_suffixes: string[];
}

export interface PaymentCapabilities {
  version: 1;
  observed_at: string;
  checkout_enabled: boolean;
  default_provider: string | null;
  providers: PaymentProviderCapability[];
}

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
  credit_grant_status: "none" | "pending" | "granted" | "failed";
  credit_granted_at?: string;
}
