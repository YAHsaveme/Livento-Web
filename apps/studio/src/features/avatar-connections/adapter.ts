import type {
  AvatarConnection,
  AvatarGender,
  AvatarProvider,
  AvatarProviderID,
  ByokAvatar,
  CheckCode,
  CheckResult,
  ConnectionList,
  ConnectionStatus,
  CreateAvatarBody,
  CreateConnectionBody,
  DeleteResult,
  UnavailableReason,
} from "./types";

// Default OFF: only the exact string "true" turns the feature on (no API call, no UI otherwise).
export function byokAvatarFlag(value: unknown = import.meta.env?.VITE_BYOK_AVATAR_ENABLED) {
  return value === "true";
}

// ---- parsing: every field and type is checked; any violation is an outage, never fake data ----

const bad = () => Object.assign(new Error("bad avatar connection response"), { code: "BAD_SHAPE" });
const obj = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw bad();
  return v as Record<string, unknown>;
};
const arr = (v: unknown): unknown[] => {
  if (!Array.isArray(v)) throw bad();
  return v;
};
const str = (v: unknown): string => {
  if (typeof v !== "string") throw bad();
  return v;
};
const bool = (v: unknown): boolean => {
  if (typeof v !== "boolean") throw bad();
  return v;
};
const posInt = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0) throw bad();
  return v;
};
const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T => {
  if (!allowed.includes(v as T)) throw bad();
  return v as T;
};
const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const time = (v: unknown): string => {
  if (typeof v !== "string" || !RFC3339.test(v) || Number.isNaN(Date.parse(v))) throw bad();
  return v;
};
const optTime = (v: unknown): string | null => (v === null ? null : time(v));
// Optional string: absent = undefined, present must be a string.
const optStr = (v: unknown): string | undefined => (v === undefined ? undefined : str(v));

export const PROVIDER_IDS = ["lemonslice", "simli", "bithuman"] as const;
const STATUSES = ["unverified", "valid", "invalid", "revoked"] as const;
const CHECK_CODES = ["ok", "invalid_key", "not_found", "unknown", "provider_error"] as const;
const GENDERS = ["male", "female", "neutral"] as const;
const UNAVAILABLE = [
  "connection_deleted",
  "connection_invalid",
  "avatar_hidden",
  "avatar_retired",
] as const;

const provider = (v: unknown): AvatarProvider => {
  const r = obj(v);
  const pattern = str(r.avatar_id_pattern);
  try {
    new RegExp(pattern); // a pattern this browser cannot compile is a bad answer, not "no rule"
  } catch {
    throw bad();
  }
  return {
    provider: oneOf<AvatarProviderID>(r.provider, PROVIDER_IDS),
    name: str(r.name),
    available: bool(r.available),
    avatar_id_label: str(r.avatar_id_label),
    avatar_id_pattern: pattern,
    help_url: str(r.help_url),
  };
};

export function parseConnection(raw: unknown): AvatarConnection {
  const r = obj(raw);
  // r.api_key / any secret field is never copied: the output is built field by field.
  return {
    id: str(r.id),
    provider: oneOf<AvatarProviderID>(r.provider, PROVIDER_IDS),
    label: str(r.label),
    secret_hint: str(r.secret_hint),
    status: oneOf<ConnectionStatus>(r.status, STATUSES),
    last_checked_at: optTime(r.last_checked_at),
    last_check_code:
      r.last_check_code === null ? null : oneOf<CheckCode>(r.last_check_code, CHECK_CODES),
    created_at: time(r.created_at),
  };
}

export function parseConnectionList(raw: unknown): ConnectionList {
  const d = obj(raw);
  return {
    max_connections: posInt(d.max_connections),
    providers: arr(d.providers).map(provider),
    connections: arr(d.connections).map(parseConnection),
  };
}

export function parseCheck(raw: unknown): CheckResult {
  const d = obj(raw);
  return {
    id: str(d.id),
    status: oneOf(d.status, ["valid", "invalid", "unverified"] as const),
    code: oneOf<CheckCode>(d.code, CHECK_CODES),
    last_checked_at: time(d.last_checked_at),
  };
}

export function parseDeleted(raw: unknown): DeleteResult {
  const d = obj(raw);
  if (d.deleted !== true) throw bad();
  return { id: str(d.id), deleted: true, affected_avatars: posInt(d.affected_avatars) };
}

export function parseAvatar(raw: unknown): ByokAvatar {
  const r = obj(raw);
  const reason = r.unavailable_reason;
  const avatar: ByokAvatar = {
    id: str(r.id),
    slug: str(r.slug),
    display_name: str(r.display_name),
    gender: oneOf<AvatarGender>(r.gender, GENDERS),
    language: str(r.language),
    provider: oneOf<AvatarProviderID>(r.provider, PROVIDER_IDS),
    avatar_id: str(r.avatar_id),
    connection_id: str(r.connection_id),
    sample_line: str(r.sample_line),
    status: oneOf(r.status, ["active", "hidden", "retired"] as const),
    available: bool(r.available),
    created_at: time(r.created_at),
  };
  const thumb = optStr(r.thumbnail_url);
  if (thumb !== undefined) avatar.thumbnail_url = thumb;
  const voice = optStr(r.suggested_voice_id);
  if (voice !== undefined) avatar.suggested_voice_id = voice;
  if (reason !== undefined)
    avatar.unavailable_reason = oneOf<UnavailableReason>(reason, UNAVAILABLE);
  return avatar;
}

export function parseAvatarList(raw: unknown): ByokAvatar[] {
  return arr(obj(raw).avatars).map(parseAvatar);
}

export function parseRetired(raw: unknown): { id: string; retired: true } {
  const d = obj(raw);
  if (d.retired !== true) throw bad();
  return { id: str(d.id), retired: true };
}

// ---- add-connection form -------------------------------------------------------------------

export interface ConnectionForm {
  provider: AvatarProviderID | "";
  label: string;
  apiKey: string;
  accepted: boolean;
}
export const emptyConnectionForm = (): ConnectionForm => ({
  provider: "",
  label: "",
  apiKey: "",
  accepted: false,
});

export const TERMS_TEXT =
  "Tôi xác nhận tài khoản và avatar này thuộc quyền sử dụng của tôi và tuân thủ điều khoản của nhà cung cấp";

// Only providers the server marks available are ever offered.
export const availableProviders = (providers: AvatarProvider[]) =>
  providers.filter((p) => p.available);

const KEY_RE = /^[\x21-\x7e]{8,256}$/; // printable ASCII, no whitespace (server rule)

export type FormErrors = Record<string, string>;

export function connectionFormErrors(
  form: ConnectionForm,
  providers: AvatarProvider[],
): FormErrors {
  const e: FormErrors = {};
  if (!availableProviders(providers).some((p) => p.provider === form.provider))
    e.provider = "Hãy chọn nhà cung cấp.";
  const label = form.label.trim();
  if (label.length < 1 || label.length > 60) e.label = "Tên gọi nhớ dài 1-60 ký tự.";
  if (!KEY_RE.test(form.apiKey)) e.apiKey = "Khóa dài 8-256 ký tự, không có khoảng trắng.";
  if (!form.accepted) e.accepted = "Bạn cần tích xác nhận này.";
  return e;
}

// Takes the form, returns the exact POST body and a copy of the form with the key already
// emptied. The caller stores `rest` BEFORE sending, so the key is gone from state whether the
// request succeeds or fails, and the body is the only holder of it.
export function prepareCreate(
  form: ConnectionForm,
  providers: AvatarProvider[],
):
  | { ok: true; body: CreateConnectionBody; rest: ConnectionForm }
  | { ok: false; errors: FormErrors } {
  const errors = connectionFormErrors(form, providers);
  if (Object.keys(errors).length || form.provider === "") return { ok: false, errors };
  return {
    ok: true,
    body: {
      provider: form.provider,
      label: form.label.trim(),
      api_key: form.apiKey,
      accept_terms: true,
    },
    rest: { ...form, apiKey: "", accepted: false },
  };
}

// ---- avatar form ---------------------------------------------------------------------------

export interface AvatarForm {
  connectionID: string;
  avatarID: string;
  displayName: string;
  gender: AvatarGender;
}
export const emptyAvatarForm = (): AvatarForm => ({
  connectionID: "",
  avatarID: "",
  displayName: "",
  gender: "female",
});

// Connections an avatar may use: not invalid, not revoked.
export const usableConnections = (cs: AvatarConnection[]) =>
  cs.filter((c) => c.status !== "invalid" && c.status !== "revoked");

export const providerOf = (providers: AvatarProvider[], id: AvatarProviderID | undefined) =>
  providers.find((p) => p.provider === id);

export function avatarFormErrors(
  form: AvatarForm,
  connections: AvatarConnection[],
  providers: AvatarProvider[],
): FormErrors {
  const e: FormErrors = {};
  const conn = usableConnections(connections).find((c) => c.id === form.connectionID);
  if (!conn) e.connectionID = "Hãy chọn một kết nối còn dùng được.";
  const name = form.displayName.trim();
  if (name.length < 1 || name.length > 120) e.displayName = "Tên hiển thị dài 1-120 ký tự.";
  const id = form.avatarID.trim();
  const spec = providerOf(providers, conn?.provider);
  if (conn && spec) {
    // Server pattern mirrored here; the server stays the authority.
    if (!new RegExp(spec.avatar_id_pattern).test(id))
      e.avatarID = `${spec.avatar_id_label} chưa đúng định dạng.`;
  } else if (!id) {
    e.avatarID = "Nhập mã avatar.";
  }
  return e;
}

export function avatarBody(form: AvatarForm): CreateAvatarBody {
  return {
    connection_id: form.connectionID,
    avatar_id: form.avatarID.trim(),
    display_name: form.displayName.trim(),
    gender: form.gender,
    language: "vi",
  };
}

// Same-provider connections an unavailable avatar can be re-linked to.
export const relinkChoices = (a: ByokAvatar, cs: AvatarConnection[]) =>
  usableConnections(cs).filter((c) => c.provider === a.provider);

// ---- read state ----------------------------------------------------------------------------

type ErrLike = { status?: number; code?: string };
export type ErrorKind = "disabled" | "forbidden" | "unavailable";

export function classifyError(error: unknown): ErrorKind {
  const e = (error ?? {}) as ErrLike;
  if (e.code === "BYOK_AVATAR_DISABLED") return "disabled";
  if (e.status === 401 || e.status === 403) return "forbidden";
  return "unavailable"; // 5xx, network, bad shape: an outage, never fake data
}

export interface PanelData {
  list: ConnectionList;
  avatars: ByokAvatar[];
}
export type ViewStatus = "loading" | "ready" | ErrorKind;
export interface PanelView {
  key: string;
  status: ViewStatus;
  data: PanelData | null;
}
export const initialView = (key: string): PanelView => ({ key, status: "loading", data: null });
export const viewFor = (v: PanelView, key: string) => (v.key === key ? v : initialView(key));

// An outage replaces the data with an error state: nothing stale or invented is shown.
export const applyError = (v: PanelView, error: unknown): PanelView => ({
  key: v.key,
  status: classifyError(error),
  data: null,
});
export const applySuccess = (v: PanelView, data: PanelData): PanelView => ({
  key: v.key,
  status: "ready",
  data,
});

// Flag off, no workspace or a role that may not read = no request at all.
export const shouldLoad = (opts: { enabled: boolean; tenantID: string; canRead: boolean }) =>
  opts.enabled && Boolean(opts.tenantID) && opts.canRead;
