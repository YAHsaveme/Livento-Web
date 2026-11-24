// Why an admin read failed, in words an operator can act on. Only what is safe to show is kept: the
// kind of failure, the HTTP status and a sanitised request id. Never the body of an answer, a token,
// an address or a message of the server.
export type AdminFailureCause =
  "network" | "busy" | "server" | "rejected" | "schema" | "invalid_request" | "unknown";

export interface AdminFailure {
  cause: AdminFailureCause;
  status?: number;
  requestId?: string;
}

// A request id is an opaque token of letters, digits and . _ : - (a UUID, "req-…"). Anything with a
// space, an @, a bracket or a length outside 6..64 is not one and is never shown.
const requestIdShape = /^[A-Za-z0-9][A-Za-z0-9._:-]{5,63}$/;
export function safeRequestId(value: unknown): string | undefined {
  return typeof value === "string" && requestIdShape.test(value) ? value : undefined;
}

const networkMessage =
  /failed to fetch|networkerror|load failed|network request failed|network error/i;

export function adminFailureOf(error: unknown): AdminFailure {
  if (typeof error !== "object" || error === null) return { cause: "unknown" };
  // The connection itself failed before any answer: fetch rejects with a TypeError whose message is
  // the browser's (Chrome, Firefox, Safari). A TypeError from reading an answer is not a network failure.
  if (error instanceof TypeError && networkMessage.test(error.message)) return { cause: "network" };
  const { status, requestId, message } = error as {
    status?: unknown;
    requestId?: unknown;
    message?: unknown;
  };
  if (typeof status === "number" && Number.isFinite(status) && status > 0) {
    const id = safeRequestId(requestId);
    const cause: AdminFailureCause =
      status === 429 ? "busy" : status >= 500 ? "server" : "rejected";
    return { cause, status, ...(id ? { requestId: id } : {}) };
  }
  // The page refused to build the request (a window or filter beyond what the API accepts).
  if (message === "INVALID_QUERY") return { cause: "invalid_request" };
  // An answer arrived but the page could not read it as the contract it expects.
  if (error instanceof Error) return { cause: "schema" };
  return { cause: "unknown" };
}

const detailFor: Record<AdminFailureCause, (label: string) => string> = {
  network: (label) =>
    `Không kết nối được máy chủ nên chưa đọc được ${label}. Kiểm tra mạng rồi bấm Tải lại dữ liệu. Đây không phải số 0.`,
  busy: (label) =>
    `Máy chủ đang giới hạn số lần đọc nên chưa lấy được ${label}. Chờ vài giây rồi tải lại. Đây không phải số 0.`,
  server: (label) =>
    `Máy chủ báo lỗi khi đọc ${label}. Cần người kỹ thuật kiểm tra nhật ký của máy chủ; gửi kèm mã bên dưới. Đây không phải số 0.`,
  rejected: (label) =>
    `Máy chủ từ chối yêu cầu đọc ${label}. Thường là giao diện và máy chủ lệch phiên bản hoặc bộ lọc không được chấp nhận; cần người kỹ thuật kiểm tra. Đây không phải số 0.`,
  schema: (label) =>
    `Máy chủ có trả lời nhưng dữ liệu ${label} không đúng dạng giao diện mong đợi, nên không hiển thị để tránh sai số. Cần người kỹ thuật kiểm tra phiên bản. Đây không phải số 0.`,
  invalid_request: (label) =>
    `Khoảng thời gian hoặc bộ lọc hiện tại vượt giới hạn nên chưa gửi được yêu cầu đọc ${label}. Chọn khoảng ngắn hơn rồi thử lại.`,
  unknown: (label) => `Chưa xác minh được ${label}. Thử lại; nếu lặp lại, báo người kỹ thuật.`,
};

const titleFor: Record<AdminFailureCause, string> = {
  network: "Không kết nối được máy chủ",
  busy: "Máy chủ đang bận",
  server: "Máy chủ báo lỗi",
  rejected: "Máy chủ từ chối yêu cầu",
  schema: "Dữ liệu trả về không đọc được",
  invalid_request: "Yêu cầu không hợp lệ",
  unknown: "Tạm thời không khả dụng",
};

function evidence(failure: AdminFailure): string {
  const parts: string[] = [];
  if (failure.status !== undefined) parts.push(`HTTP ${failure.status}`);
  if (failure.requestId) parts.push(`Mã yêu cầu: ${failure.requestId}`);
  return parts.join(" · ");
}

/** Title and full explanation for a panel; `label` is what could not be read ("doanh thu"). */
export function adminFailureText(
  failure: AdminFailure | undefined,
  label: string,
): { title: string; detail: string } {
  const known = failure ?? { cause: "unknown" as const };
  const proof = evidence(known);
  return {
    title: titleFor[known.cause],
    detail: `${detailFor[known.cause](label)}${proof ? ` ${proof}.` : ""}`,
  };
}

/**
 * One line for a list of notices. Without details it is the sentence the page always had, so a
 * failure that carries no cause still reads the same.
 */
export function adminFailureSentence(failure: AdminFailure | undefined, label: string): string {
  if (!failure) return `Tạm thời chưa thể xác minh ${label}.`;
  return adminFailureText(failure, label).detail;
}
