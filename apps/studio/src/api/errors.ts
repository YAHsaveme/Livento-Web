export class ApiError extends Error {
  code: string;
  status: number;
  // Typed error body `data` (e.g. stale_generation carries current_generation).
  data?: unknown;

  constructor(message: string, code = "API_ERROR", status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
