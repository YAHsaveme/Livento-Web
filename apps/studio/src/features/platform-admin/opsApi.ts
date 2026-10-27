import { adminBase } from "./client.ts";
import { hasPlatformClaim } from "./session.ts";

// Operator actions that used to need a hand-run command: end a stuck live session, change the admin password.
export class OpsApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  constructor(status: number, code = "") {
    super("OPS_REQUEST_FAILED");
    this.status = status;
    this.code = code;
  }
}

export interface LiveSession {
  id: string;
  tenant_id: string;
  title: string;
  status: "preparing" | "ready" | "live" | "paused" | "ending";
  created_at: string;
  updated_at: string;
}

export const liveSessionStatusLabel: Record<LiveSession["status"], string> = {
  preparing: "Đang chuẩn bị",
  ready: "Sẵn sàng",
  live: "Đang live",
  paused: "Tạm dừng",
  ending: "Đang kết thúc",
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const hasOnly = (v: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(v).length === keys.length && keys.every((k) => k in v);
const validTime = (v: unknown): v is string =>
  typeof v === "string" && !Number.isNaN(Date.parse(v));

export function parseLiveSessions(raw: unknown): LiveSession[] {
  if (!isRecord(raw) || !hasOnly(raw, ["sessions"]) || !Array.isArray(raw.sessions))
    throw new Error("INVALID_LIVE_SESSIONS");
  if (raw.sessions.length > 100) throw new Error("INVALID_LIVE_SESSIONS");
  return raw.sessions.map((row): LiveSession => {
    if (
      !isRecord(row) ||
      !hasOnly(row, ["id", "tenant_id", "title", "status", "created_at", "updated_at"]) ||
      typeof row.id !== "string" ||
      !uuidPattern.test(row.id) ||
      typeof row.tenant_id !== "string" ||
      !uuidPattern.test(row.tenant_id) ||
      typeof row.title !== "string" ||
      row.title.length > 300 ||
      typeof row.status !== "string" ||
      !(row.status in liveSessionStatusLabel) ||
      !validTime(row.created_at) ||
      !validTime(row.updated_at)
    )
      throw new Error("INVALID_LIVE_SESSIONS");
    return row as unknown as LiveSession;
  });
}

async function opsRequest(
  token: string,
  path: string,
  method: "GET" | "POST",
  signal: AbortSignal,
  body?: unknown,
): Promise<unknown> {
  if (!hasPlatformClaim(token)) throw new OpsApiError(403);
  signal.throwIfAborted();
  let response: Response;
  try {
    response = await fetch(`${adminBase()}/platform-admin/${path}`, {
      method,
      signal,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Livento-Client": "web",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new OpsApiError(0);
  }
  if (!response.ok) {
    let code = "";
    try {
      const parsed: unknown = await response.json();
      const error = isRecord(parsed) ? parsed.error : null;
      const raw = isRecord(error) ? error.code : null;
      if (typeof raw === "string" && /^[A-Z][A-Z0-9_]{2,63}$/.test(raw)) code = raw;
    } catch {
      // The status alone decides the message.
    }
    throw new OpsApiError(response.status, code);
  }
  return response.json();
}

export async function readLiveSessions(token: string, signal: AbortSignal) {
  return parseLiveSessions(await opsRequest(token, "live-sessions", "GET", signal));
}

export async function forceEndLiveSession(
  token: string,
  session: Pick<LiveSession, "id" | "tenant_id">,
  reason: string,
  signal: AbortSignal,
) {
  if (!uuidPattern.test(session.id) || !uuidPattern.test(session.tenant_id))
    throw new Error("INVALID_LIVE_SESSION_ID");
  const out = await opsRequest(
    token,
    `live-sessions/${session.tenant_id}/${session.id}/force-end`,
    "POST",
    signal,
    { reason },
  );
  if (!isRecord(out) || out.id !== session.id || typeof out.status !== "string")
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return out.status;
}

export const minPasswordLength = 10;
export const maxPasswordBytes = 72;

/** Same rules the server enforces; the server stays the authority. */
export function passwordProblem(current: string, next: string, again: string): string {
  if (!current) return "Nhập mật khẩu hiện tại.";
  const bytes = new TextEncoder().encode(next).length;
  if (bytes < minPasswordLength) return `Mật khẩu mới cần ít nhất ${minPasswordLength} ký tự.`;
  if (bytes > maxPasswordBytes) return "Mật khẩu mới quá dài (tối đa 72 byte).";
  if (next === current) return "Mật khẩu mới phải khác mật khẩu hiện tại.";
  if (new Set(Array.from(next)).size < 2) return "Mật khẩu mới không được chỉ lặp một ký tự.";
  if (next !== again) return "Hai lần nhập mật khẩu mới chưa giống nhau.";
  return "";
}

export async function changeAdminPassword(
  token: string,
  current: string,
  next: string,
  signal: AbortSignal,
) {
  const out = await opsRequest(token, "password", "POST", signal, {
    current_password: current,
    new_password: next,
  });
  if (!isRecord(out) || out.changed !== true) throw new Error("MISMATCHED_RESPONSE_SCOPE");
}

const messages: Record<string, string> = {
  LIVE_SESSION_NOT_FOUND: "Không tìm thấy phiên này nữa.",
  LIVE_SESSION_ALREADY_ENDED: "Phiên này đã kết thúc rồi.",
  LIVE_SESSION_STILL_RUNNING:
    "Phiên này vẫn đang chạy thật, không phải phiên treo nên admin không dừng được. Khách tự dừng bằng nút Dừng trong Studio.",
  LIVE_SESSION_INVALID: "Thông tin gửi đi chưa hợp lệ. Lý do cần ít nhất 3 ký tự.",
  LIVE_SESSIONS_UNAVAILABLE: "Chưa kết nối được dịch vụ phiên live. Thử lại sau ít phút.",
  PASSWORD_INVALID: "Mật khẩu mới chưa đạt yêu cầu.",
  PASSWORD_CURRENT_WRONG: "Mật khẩu hiện tại chưa đúng.",
  PASSWORD_CONFLICT: "Mật khẩu vừa được đổi ở nơi khác. Tải lại trang rồi thử lại.",
  PASSWORD_UNAVAILABLE: "Chưa lưu được mật khẩu. Mật khẩu cũ vẫn dùng được, thử lại sau.",
  PLATFORM_ADMIN_RATE_LIMITED: "Thử quá nhiều lần. Đợi một phút rồi thử lại.",
};

export function opsErrorMessage(error: unknown): string {
  if (error instanceof OpsApiError) {
    if (messages[error.code]) return messages[error.code];
    if (error.status === 401 || error.status === 403)
      return "Phiên đăng nhập hết hạn hoặc không đủ quyền.";
    if (error.status === 404) return "Chức năng này chưa được bật trên máy chủ.";
    if (error.status === 429) return messages.PLATFORM_ADMIN_RATE_LIMITED;
  }
  return "Không gửi được yêu cầu. Kiểm tra mạng rồi thử lại.";
}
