export class ApiError extends Error {
  code: string;
  status: number;
  // Typed error body `data` (e.g. stale_generation carries current_generation).
  data?: unknown;
  // The envelope's error object (extra fields such as retry_after_s or indexes) and the Retry-After header.
  details?: unknown;
  retryAfterS?: number;

  constructor(message: string, code = "API_ERROR", status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
