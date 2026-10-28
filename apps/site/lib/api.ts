export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: { code?: string; message?: string };
}

export interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}

export interface User {
  id: string;
  email: string;
  full_name?: string;
  is_active: boolean;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
}

export interface AIHostSummary {
  id: string;
  name: string;
}

export interface StreamSummary {
  id: string;
  tenant_id: string;
  ai_host_id: string;
  title: string;
  platform: string;
  status: string;
  scheduled_start_at: string;
  created_at?: string;
  updated_at?: string;
  metadata?: Record<string, unknown>;
  cast?: Array<{ ai_host_id: string }>;
}

export interface ProjectSummary extends StreamSummary {
  workspace_name: string;
  host_names: string[];
}

// Studio hosts the account verification screen.
export function openVerification(returnTo: string) {
  window.location.assign(`/studio?verify=1&returnTo=${encodeURIComponent(returnTo)}`);
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status = 500,
    public readonly code = "API_ERROR",
  ) {
    super(message);
  }
}

let accessToken = "";

function isEnvelope<T>(value: ApiEnvelope<T> | T): value is ApiEnvelope<T> {
  return typeof value === "object" && value !== null && "success" in value;
}

function fallbackMessage(status: number) {
  if (status === 400) return "Thông tin gửi lên chưa hợp lệ.";
  if (status === 401) return "Email hoặc mật khẩu chưa chính xác.";
  if (status === 403) return "Bạn chưa có quyền thực hiện thao tác này.";
  if (status === 404) return "Dịch vụ LIVENTO chưa sẵn sàng.";
  if (status === 409) return "Thông tin này đã tồn tại hoặc vừa được thay đổi.";
  if (status === 429) return "Bạn thao tác quá nhanh. Vui lòng chờ một chút.";
  return status >= 500 ? "Hệ thống đang bận. Vui lòng thử lại sau." : "Yêu cầu chưa thể hoàn tất.";
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: unknown;
    token?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    "X-Livento-Client": "web-next-shadow",
    ...options.headers,
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["Idempotency-Key"] = `next-${crypto.randomUUID()}`;
  const token = options.token ?? accessToken;
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: "include",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(
      "Không thể kết nối API LIVENTO. Vui lòng kiểm tra backend.",
      503,
      "NETWORK_ERROR",
    );
  }

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? ((await response.json()) as ApiEnvelope<T> | T)
    : undefined;

  if (!response.ok) {
    const error = payload && isEnvelope(payload) ? payload.error : undefined;
    if (
      error?.code === "ACCOUNT_VERIFICATION_REQUIRED" &&
      !window.location.search.includes("verify=1")
    ) {
      openVerification(window.location.pathname + window.location.search);
    }
    throw new ApiError(
      error?.message || fallbackMessage(response.status),
      response.status,
      error?.code ?? "HTTP_ERROR",
    );
  }
  if (response.status === 204) return undefined as T;
  if (payload === undefined)
    throw new ApiError(
      "API trả về định dạng không hợp lệ.",
      response.status,
      "INVALID_CONTENT_TYPE",
    );
  if (isEnvelope(payload)) {
    if (!payload.success || payload.data === undefined) {
      throw new ApiError(
        payload.error?.message || "API không trả về dữ liệu.",
        response.status,
        payload.error?.code ?? "EMPTY_RESPONSE",
      );
    }
    return payload.data;
  }
  return payload;
}

export async function login(email: string, password: string, remember: boolean) {
  const tokens = await apiRequest<TokenResponse>("/auth/login", {
    method: "POST",
    body: { email: email.trim(), password, remember },
  });
  accessToken = tokens.access_token;
  return tokens;
}

export function register(email: string, password: string, fullName: string) {
  return apiRequest<User>("/auth/register", {
    method: "POST",
    body: {
      email: email.trim(),
      password,
      full_name: fullName.trim(),
      legal_version: "2026-10-21",
    },
  });
}

export function requestPasswordReset(email: string) {
  return apiRequest<{ sent: boolean }>("/auth/forgot-password", {
    method: "POST",
    body: { email: email.trim() },
  });
}

export async function resetPassword(input: { email: string; otp: string; new_password: string }) {
  const result = await apiRequest("/auth/reset-password", { method: "POST", body: input });
  accessToken = "";
  return result;
}

export async function refreshSession() {
  try {
    const tokens = await apiRequest<TokenResponse>("/auth/refresh", { method: "POST", body: {} });
    accessToken = tokens.access_token;
    return true;
  } catch (error) {
    accessToken = "";
    if (error instanceof ApiError && error.status === 401) return false;
    throw error;
  }
}

async function authenticatedRequest<T>(path: string) {
  try {
    return await apiRequest<T>(path);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || !(await refreshSession()))
      throw error;
    return apiRequest<T>(path);
  }
}

export async function loadProjectLibrary(): Promise<{
  workspaces: Workspace[];
  projects: ProjectSummary[];
}> {
  if (!accessToken && !(await refreshSession()))
    throw new ApiError("Phiên đăng nhập đã hết hạn.", 401, "SESSION_EXPIRED");
  const workspaces = await authenticatedRequest<Workspace[] | null>("/tenants/workspaces/").then(
    (items) => items ?? [],
  );
  const projectGroups = await Promise.all(
    workspaces.map(async (workspace) => {
      const [streams, hosts] = await Promise.all([
        authenticatedRequest<StreamSummary[] | null>(`/workspaces/${workspace.id}/streams/`).then(
          (items) => items ?? [],
        ),
        authenticatedRequest<AIHostSummary[] | null>(`/workspaces/${workspace.id}/ai-hosts/`).then(
          (items) => items ?? [],
        ),
      ]);
      const names = new Map(hosts.map((host) => [host.id, host.name]));
      return streams.map((stream): ProjectSummary => {
        const hostIds = stream.cast?.map((member) => member.ai_host_id) ?? [stream.ai_host_id];
        return {
          ...stream,
          workspace_name: workspace.name,
          host_names: hostIds
            .map((id) => names.get(id))
            .filter((name): name is string => Boolean(name)),
        };
      });
    }),
  );
  return { workspaces, projects: projectGroups.flat() };
}

export interface AccountState {
  email: string;
  email_verified: boolean;
  legal_version: string;
  required_legal_version: string;
}
export async function getAccountState() {
  if (!accessToken && !(await refreshSession()))
    throw new ApiError("Vui lòng đăng nhập lại.", 401, "UNAUTHORIZED");
  return apiRequest<AccountState>("/auth/me");
}
export async function requestEmailVerification() {
  return apiRequest("/auth/me/verification", { method: "POST", body: {} });
}
export async function finishEmailVerification(code: string) {
  const pair = await apiRequest<TokenResponse>("/auth/me/verify-email", {
    method: "POST",
    body: { code },
  });
  accessToken = pair.access_token;
  return getAccountState();
}
export async function acceptCurrentLegal(version: string) {
  const pair = await apiRequest<TokenResponse>("/auth/me/legal-consent", {
    method: "POST",
    body: { version },
  });
  accessToken = pair.access_token;
  return getAccountState();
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

const legacySupportTokenKey = "livento.support_token";
const supportConversationKey = "livento.support_conversation";
let supportAccessToken = "";

export async function startSupportConversation(message: string): Promise<SupportSession> {
  const session = await apiRequest<SupportSession>("/customer/support/conversations", {
    method: "POST",
    body: { message },
    token: "",
  });
  supportAccessToken = session.access_token || "";
  window.sessionStorage.removeItem(legacySupportTokenKey);
  window.sessionStorage.setItem(supportConversationKey, session.conversation_id);
  return session;
}

export async function replySupportConversation(message: string): Promise<SupportSession> {
  const conversationID = window.sessionStorage.getItem(supportConversationKey) || "";
  window.sessionStorage.removeItem(legacySupportTokenKey);
  if (!conversationID || !supportAccessToken) {
    throw new ApiError(
      "Phiên hỗ trợ đã hết hạn. Vui lòng bắt đầu cuộc trò chuyện mới.",
      401,
      "SUPPORT_SESSION_EXPIRED",
    );
  }
  return apiRequest<SupportSession>(
    `/customer/support/conversations/${encodeURIComponent(conversationID)}/messages`,
    {
      method: "POST",
      body: { message },
      token: "",
      headers: { "X-Support-Token": supportAccessToken },
    },
  );
}
