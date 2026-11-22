import type { ApiEnvelope, ConnectionMode, TokenResponse, User } from "../types";
import { accessTokenNeedsRefresh, redirectToLogin } from "../auth/session";
import { ApiError } from "./errors";
import { clearPending } from "../features/merchant-outcomes/pendingCommands";
import { shownExecutions } from "../features/studio-actions/executionOutcome";
import { delay, isEnvelope, httpErrorMessage, typedErrorMessage } from "./helpers";
import { isPlatformToken } from "../features/platform-admin/session";
import { clearScriptDrafts } from "../features/studio-actions/scriptDraftStorage";

const tokenKey = "livento.access_token";
const refreshTokenKey = "livento.refresh_token";
const demoAuthEnabled =
  import.meta.env.DEV && import.meta.env.VITE_LIVENTO_ENABLE_DEMO_AUTH === "true";
const demoDataEnabled =
  import.meta.env.DEV && import.meta.env.VITE_LIVENTO_ENABLE_DEMO_DATA === "true";
let accessTokenMemory = "";
let tokenRevision = 0;
const refreshFlights = new Map<string, Promise<boolean>>();
const tokenListeners = new Set<() => void>();
export function subscribeAccessToken(listener: () => void): () => void {
  tokenListeners.add(listener);
  return () => tokenListeners.delete(listener);
}
export function readAccessToken(): string {
  return accessTokenMemory;
}

export interface AIRuntimeScriptSetBindingResponse {
  ok: boolean;
  session_id: string;
  binding: {
    script_set_id: string;
    products: Array<{ product_id: string; approved_version_id: string; spoken_text: string }>;
  };
}

export class ApiTransport {
  baseURL: string;

  mode: ConnectionMode = "checking";

  constructor(baseURL = import.meta.env.VITE_LIVENTO_API_BASE_URL || "/api/v1") {
    this.baseURL = baseURL.replace(/\/$/, "");
  }

  // Every merchant fetch path (transport, CustomerApi, realtime, runtime operations) reads
  // api.token, so a platform credential misplaced into the merchant session is never exposed.
  // readAccessToken() still returns it so the App wrapper can show the isolation notice.
  get token() {
    return isPlatformToken(accessTokenMemory) ? "" : accessTokenMemory;
  }

  get userID() {
    const token = this.token;
    if (!token) return "";
    try {
      const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const decoded = JSON.parse(
        window.atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "=")),
      ) as { user_id?: string; sub?: string };
      return decoded.user_id || decoded.sub || "";
    } catch {
      return "";
    }
  }

  setTokens(tokens: TokenResponse) {
    tokenRevision++;
    accessTokenMemory = tokens.access_token;
    // Refresh tokens stay in an HttpOnly cookie; remove legacy browser storage.
    window.sessionStorage.removeItem(tokenKey);
    window.localStorage.removeItem(tokenKey);
    window.localStorage.removeItem(refreshTokenKey);
    tokenListeners.forEach((listener) => listener());
  }

  clearTokens(explicitLogout = true) {
    tokenRevision++;
    accessTokenMemory = "";
    clearPending(window.sessionStorage); // P0-FB-021: pending command ids die with the login
    shownExecutions.reset(); // ... and so does the confirmed eligibility
    window.sessionStorage.removeItem(tokenKey);
    if (explicitLogout) {
      window.sessionStorage.removeItem("livento.studio.open-session");
      window.sessionStorage.removeItem("livento.studio.workspace");
      clearScriptDrafts();
    }
    window.localStorage.removeItem(refreshTokenKey);
    window.localStorage.removeItem(tokenKey);
    tokenListeners.forEach((listener) => listener());
  }

  getGoogleLoginURL(returnTo = "/studio") {
    return `${this.baseURL}/auth/google/login?returnTo=${encodeURIComponent(returnTo)}`;
  }

  async checkGateway(): Promise<ConnectionMode> {
    if (demoDataEnabled) {
      this.mode = "mock";
      return this.mode;
    }
    try {
      const healthURL = this.baseURL.endsWith("/api/v1")
        ? `${this.baseURL.slice(0, -7)}/healthz`
        : `${this.baseURL}/healthz`;
      const response = await fetch(healthURL, { method: "GET", credentials: "include" });
      const payload = await response.text();
      this.mode =
        response.ok && (payload.includes('"status":"ok"') || payload.trim() === "OK")
          ? "connected"
          : demoDataEnabled
            ? "mock"
            : "error";
    } catch {
      this.mode = demoDataEnabled ? "mock" : "error";
    }
    return this.mode;
  }

  async login(email: string, password: string, remember = false): Promise<TokenResponse> {
    return this.request<TokenResponse>("/auth/login", {
      method: "POST",
      body: { email, password, remember },
      mock: {
        access_token: "mock-access-token",
        refresh_token: "mock-refresh-token",
        expires_in: 900,
      },
      fallbackOnError: demoAuthEnabled,
    }).then((tokens) => {
      this.setTokens(tokens);
      return tokens;
    });
  }

  async register(
    email: string,
    password: string,
    fullName: string,
    workspaceName = "",
  ): Promise<User> {
    return this.request<User>("/auth/register", {
      method: "POST",
      body: {
        email,
        password,
        full_name: fullName,
        legal_version: "2026-10-21",
        ...(workspaceName ? { workspace_name: workspaceName } : {}),
      },
      mock: {
        id: "user-demo-001",
        email,
        full_name: fullName,
        is_active: true,
      },
      fallbackOnError: demoAuthEnabled,
    });
  }

  async requestPasswordReset(email: string): Promise<{ sent: boolean }> {
    return this.request<{ sent: boolean }>("/auth/forgot-password", {
      method: "POST",
      body: { email },
      mock: { sent: true },
      fallbackOnError: demoAuthEnabled,
    });
  }

  refreshSession(): Promise<boolean> {
    const existing = refreshFlights.get(this.baseURL);
    if (existing) return existing;
    const flight = this.performRefresh().finally(() => {
      if (refreshFlights.get(this.baseURL) === flight) refreshFlights.delete(this.baseURL);
    });
    refreshFlights.set(this.baseURL, flight);
    return flight;
  }

  private async performRefresh(): Promise<boolean> {
    const revision = tokenRevision;
    try {
      const response = await fetch(`${this.baseURL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Livento-Client": "web",
        },
        body: "{}",
      });
      // Another issuer (login/claims refresh) or logout won while this request was pending.
      // Never overwrite its credentials, including when the old cookie gets a 401.
      if (revision !== tokenRevision) return Boolean(this.token);
      // 401 = expired/revoked cookie; 400 = no refresh cookie at all (never signed in, or the account
      // was removed). Both mean "signed out", so the caller sends the visitor to the login page.
      if (response.status === 401 || response.status === 400) {
        this.clearTokens(false);
        return false;
      }
      if (!response.ok)
        throw new ApiError(
          httpErrorMessage(response.status),
          "SESSION_REFRESH_UNAVAILABLE",
          response.status,
        );

      const json = (await response.json()) as ApiEnvelope<TokenResponse> | TokenResponse;
      const tokens = isEnvelope(json) ? json.data : json;
      if (revision !== tokenRevision) return Boolean(this.token);
      if (!tokens?.access_token) {
        throw new ApiError("Phản hồi xác thực không hợp lệ.", "INVALID_REFRESH_RESPONSE", 502);
      }
      this.setTokens(tokens);
      return true;
    } catch (error) {
      if (revision !== tokenRevision) return Boolean(this.token);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        "Chưa thể làm mới phiên đăng nhập. Vui lòng thử lại.",
        "SESSION_REFRESH_UNAVAILABLE",
        503,
      );
    }
  }

  async refreshWorkspaceClaims(): Promise<void> {
    if (this.mode === "mock") return;
    if (!(await this.refreshSession())) {
      throw new ApiError(
        "Dữ liệu đã được lưu nhưng phiên đăng nhập cần được xác thực lại.",
        "SESSION_REFRESH_REQUIRED",
        401,
      );
    }
  }

  async request<T>(
    path: string,
    options: {
      method?: string;
      body?: unknown;
      rawBody?: BodyInit;
      contentType?: string;
      mock?: T;
      fallbackOnError?: boolean;
      idempotencyKey?: string;
      optional?: boolean;
      signal?: AbortSignal;
      /** "blob": the success body is audio, not the JSON envelope. */
      responseType?: "blob";
    },
  ): Promise<T> {
    if (isPlatformToken(accessTokenMemory)) {
      throw new ApiError(
        "Mã quản trị hệ thống không được dùng cho thao tác doanh nghiệp.",
        "PLATFORM_IDENTITY_ISOLATED",
        403,
      );
    }
    const allowFallback =
      options.mock !== undefined &&
      (options.fallbackOnError === true || (options.fallbackOnError !== false && demoDataEnabled));
    if (this.mode === "mock" && allowFallback) {
      return delay(options.mock as T);
    }

    try {
      const idempotencyKey = options.idempotencyKey || `web-${crypto.randomUUID()}`;
      const execute = () => {
        if (isPlatformToken(accessTokenMemory)) {
          throw new ApiError(
            "Mã quản trị hệ thống không được dùng cho thao tác doanh nghiệp.",
            "PLATFORM_IDENTITY_ISOLATED",
            403,
          );
        }
        const headers: Record<string, string> = {
          "Idempotency-Key": idempotencyKey,
          "X-Livento-Client": "web",
        };
        if (options.rawBody !== undefined)
          headers["Content-Type"] = options.contentType || "application/octet-stream";
        else if (options.body !== undefined) headers["Content-Type"] = "application/json";
        if (this.token) headers.Authorization = `Bearer ${this.token}`;
        return fetch(`${this.baseURL}${path}`, {
          method: options.method || "GET",
          credentials: "include",
          signal: options.signal,
          headers,
          body:
            options.rawBody !== undefined
              ? options.rawBody
              : options.body !== undefined
                ? JSON.stringify(options.body)
                : undefined,
        });
      };

      if (
        !path.startsWith("/auth/") &&
        accessTokenNeedsRefresh(this.token) &&
        !(await this.refreshSession())
      ) {
        redirectToLogin();
        throw new ApiError(
          "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
          "SESSION_EXPIRED",
          401,
        );
      }

      const requestRevision = tokenRevision;
      let response = await execute();
      if (response.status === 401 && !path.startsWith("/auth/")) {
        if (!(requestRevision !== tokenRevision && this.token) && !(await this.refreshSession())) {
          redirectToLogin();
          throw new ApiError(
            "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
            "SESSION_EXPIRED",
            401,
          );
        }
        response = await execute();
      }

      const contentType = response.headers.get("content-type") || "";
      if (!response.ok) {
        let message = httpErrorMessage(response.status);
        let code = "HTTP_ERROR";
        let errorData: unknown;
        let errorDetails: unknown;
        if (contentType.includes("application/json")) {
          const errorPayload = (await response.json()) as ApiEnvelope<unknown>;
          if (isEnvelope(errorPayload) && errorPayload.error) {
            code = errorPayload.error.code || code;
            message =
              typedErrorMessage(code, errorPayload.error.message) ||
              errorPayload.error.message ||
              message;
            errorData = errorPayload.data;
            errorDetails = errorPayload.error;
          }
        }
        if (
          code === "ACCOUNT_VERIFICATION_REQUIRED" &&
          !window.location.search.includes("verify=1")
        ) {
          const destination =
            window.location.pathname + window.location.search + window.location.hash;
          window.location.assign(`/studio?verify=1&returnTo=${encodeURIComponent(destination)}`);
        }
        const failure = new ApiError(message, code, response.status);
        failure.data = errorData;
        failure.details = errorDetails;
        const retryAfter = Number(response.headers.get("Retry-After"));
        if (Number.isFinite(retryAfter) && retryAfter > 0) failure.retryAfterS = retryAfter;
        throw failure;
      }

      if (response.status === 204) {
        if (this.mode !== "mock") this.mode = "connected";
        return undefined as T;
      }

      if (options.responseType === "blob") {
        if (!contentType.startsWith("audio/")) {
          throw new ApiError(
            "API trả về định dạng không hợp lệ.",
            "INVALID_CONTENT_TYPE",
            response.status,
          );
        }
        if (this.mode !== "mock") this.mode = "connected";
        return (await response.blob()) as T;
      }

      if (!contentType.includes("application/json")) {
        throw new ApiError(
          "API trả về định dạng không hợp lệ.",
          "INVALID_CONTENT_TYPE",
          response.status,
        );
      }

      const json = (await response.json()) as ApiEnvelope<T> | T;
      if (isEnvelope(json)) {
        if (!json.success && json.error) {
          throw new ApiError(
            typedErrorMessage(json.error.code, json.error.message) || json.error.message,
            json.error.code,
            response.status,
          );
        }
        if (json.data === undefined)
          throw new ApiError("API không trả về dữ liệu.", "EMPTY_RESPONSE", response.status);
        if (this.mode !== "mock") this.mode = "connected";
        return json.data;
      }
      if (this.mode !== "mock") this.mode = "connected";
      return json as T;
    } catch (error) {
      if (allowFallback) {
        if (import.meta.env.DEV)
          console.warn("[LiventoApi] Using explicitly enabled demo response", path, error);
        this.mode = "mock";
        return delay(options.mock as T);
      }
      if (error instanceof ApiError) throw error;
      if (!options.optional) this.mode = "error";
      throw new ApiError(
        "Không thể kết nối API LIVENTO. Vui lòng kiểm tra cấu hình backend.",
        "NETWORK_ERROR",
        503,
      );
    }
  }
}
