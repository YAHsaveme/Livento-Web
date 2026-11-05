// Generated from API docs/openapi/notifications.openapi.json. Do not edit.
// Source SHA256: 7cd940fd7d86a456bc0eff8a3355dd4f431734c5bac422f954a898d012812230
export interface InboxAction {
  kind: "billing" | "usage" | "history" | "connections";
  resource_id: string | null;
}
export interface InboxNotification {
  id: string;
  kind:
    | "payment_received"
    | "credit_granted"
    | "balance_low"
    | "credit_exhausted"
    | "session_ended"
    | "facebook_expiring"
    | "facebook_expired";
  title: string;
  plain_text: string;
  severity: "info" | "warning" | "error";
  created_at: string;
  read_at: string | null;
  expires_at: string;
  action: InboxAction;
  data_origin: "operational";
  outcome:
    | ""
    | "completed"
    | "failed_to_start"
    | "stopped"
    | "canceled"
    | "credit_exhausted"
    | "interrupted"
    | "terminal_unknown";
}
export interface InboxPage {
  items: Array<InboxNotification>;
  next_cursor: string;
  unread_count: number;
}
export interface InboxReadResult {
  id: string;
  read_at: string;
  unread_count: number;
}
