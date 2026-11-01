// "Kết nối avatar riêng" (BYOK avatar). Shapes follow BYOK_AVATAR_API_CONTRACT_2026-11-01.md.
// The provider API key exists only in CreateConnectionBody; no response type has a key field.

export type AvatarProviderID =
  "lemonslice" | "simli" | "bithuman" | "beyondpresence" | "tavus" | "anam" | "runway";
export type ConnectionStatus = "unverified" | "valid" | "invalid" | "revoked";
export type CheckCode = "ok" | "invalid_key" | "not_found" | "unknown" | "provider_error";

// One extra avatar input, built from the server list (Tavus pal_id, Runway kind, ...).
export interface AvatarParamSpec {
  key: string;
  label: string;
  pattern: string;
  required: boolean;
  default?: string;
  options?: Array<{ value: string; label: string }>;
}

export interface AvatarProvider {
  provider: AvatarProviderID;
  name: string;
  available: boolean;
  avatar_id_label: string;
  avatar_id_pattern: string;
  help_url: string;
  secret_label: string;
  avatar_params: AvatarParamSpec[];
}

export interface AvatarConnection {
  id: string;
  provider: AvatarProviderID;
  label: string;
  secret_hint: string;
  status: ConnectionStatus;
  last_checked_at: string | null;
  last_check_code: CheckCode | null;
  created_at: string;
}

export interface ConnectionList {
  max_connections: number;
  /** Paid-plan gate: anything but an explicit true from the API means false (fail closed). */
  byok_allowed: boolean;
  providers: AvatarProvider[];
  connections: AvatarConnection[];
}

export interface CheckResult {
  id: string;
  status: "valid" | "invalid" | "unverified";
  code: CheckCode;
  last_checked_at: string;
}

export interface DeleteResult {
  id: string;
  deleted: true;
  affected_avatars: number;
}

export type AvatarGender = "male" | "female" | "neutral";
export type UnavailableReason =
  "connection_deleted" | "connection_invalid" | "avatar_hidden" | "avatar_retired";

export interface ByokAvatar {
  id: string;
  slug: string;
  display_name: string;
  gender: AvatarGender;
  language: string;
  provider: AvatarProviderID;
  avatar_id: string;
  avatar_params: Record<string, string>; // always an object, {} when none
  connection_id: string;
  thumbnail_url?: string;
  suggested_voice_id?: string;
  sample_line: string;
  status: "active" | "hidden" | "retired";
  available: boolean;
  unavailable_reason?: UnavailableReason;
  created_at: string;
}

// The only place a key is ever put: the single POST body.
export interface CreateConnectionBody {
  provider: AvatarProviderID;
  label: string;
  api_key: string;
  accept_terms: true;
}

export interface CreateAvatarBody {
  connection_id: string;
  avatar_id: string;
  display_name: string;
  gender: AvatarGender;
  language: "vi";
  avatar_params?: Record<string, string>; // omitted when empty
}

export interface PatchAvatarBody {
  connection_id?: string;
  display_name?: string;
  avatar_params?: Record<string, string>; // replaces the whole object; {} clears
}
