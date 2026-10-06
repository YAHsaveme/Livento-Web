// Vietnamese labels for the durable terminal record. Unknown codes get a neutral fallback
// (never a guessed reason); the machine code stays visible for support when it is safe.

const reasons: Record<string, string> = {
  normal_end: "Kết thúc bình thường theo yêu cầu của bạn",
  merchant_emergency_end: "Bạn đã dừng khẩn cấp",
  pre_live_cancel: "Đã hủy trước khi phát cho người xem",
  entitlement_exhausted: "Hết thời gian Live Credit",
  execution_failed: "Phiên AI gặp sự cố và đã dừng",
};

const failures: Record<string, string> = {
  runtime_lost: "Mất kết nối với bộ điều khiển AI",
  runtime_error: "Bộ điều khiển AI gặp lỗi",
  platform_failed: "Nền tảng phát sóng báo lỗi",
  media_failed: "Luồng hình/tiếng gặp lỗi",
  cleanup_failed: "Dọn dẹp tài nguyên sau phiên không thành công",
  safety_failed: "Hệ thống an toàn nội dung đã dừng phiên",
  control_lost: "Mất khả năng điều khiển phiên",
};

const cleanups: Record<string, string> = {
  pending: "Chờ dọn dẹp",
  retrying: "Đang thử dọn dẹp lại",
  succeeded: "Đã dọn dẹp xong",
  failed: "Dọn dẹp không thành công",
};

const outcomes: Record<string, string> = {
  ENDED: "Đã kết thúc",
  CANCELED: "Đã hủy",
  FAILED: "Thất bại",
};

const phases: Record<string, string> = {
  preparing: "Đang chuẩn bị",
  ready: "Đã sẵn sàng",
  warming: "Đang khởi động phát sóng AI",
  selling: "Đang bán hàng",
  closing: "Đang kết thúc (chưa hoàn tất)",
  ending: "Đang dừng (chưa hoàn tất)",
  ended: "Đã kết thúc",
  failed: "Đã thất bại",
};

export const UNKNOWN_REASON = "Lý do dừng chưa được nhận diện";
export const UNKNOWN_FAILURE = "Loại sự cố chưa được nhận diện";

const has = (table: Record<string, string>, key: string | null | undefined): key is string =>
  key != null && Object.prototype.hasOwnProperty.call(table, key);

// The API replaces any unrecognized value with the neutral "unknown": never shown as a code.
export const safeMachineCode = (code: string | null | undefined): string | null =>
  code && code !== "unknown" && /^[a-z0-9_.-]{1,64}$/i.test(code) ? code : null;

export const reasonLabel = (code: string | null | undefined) =>
  has(reasons, code) ? reasons[code] : UNKNOWN_REASON;
export const failureLabel = (cls: string | null | undefined) =>
  has(failures, cls) ? failures[cls] : UNKNOWN_FAILURE;
export const cleanupLabel = (status: string) =>
  has(cleanups, status) ? cleanups[status] : "Chưa rõ trạng thái dọn dẹp";
export const outcomeLabel = (o: string) => (has(outcomes, o) ? outcomes[o] : "Chưa rõ kết quả");
export const phaseLabel = (p: string) => (has(phases, p) ? phases[p] : "Chưa rõ pha thực thi");
export const reasonCodes = Object.keys(reasons);
export const failureClasses = Object.keys(failures);
