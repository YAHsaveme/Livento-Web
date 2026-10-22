// Generated from API docs/openapi/notifications.openapi.json. Do not edit.
// Source SHA256: fd2088437aaeb73353aa909c6f3ee84f39945b2ecd8164bdd26e29a4a876b071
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
