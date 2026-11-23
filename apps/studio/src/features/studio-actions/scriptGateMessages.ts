const labels: Record<string, string> = {
  CLAIM_PRICE: "Giá trong lời thoại chưa khớp dữ liệu sản phẩm đã duyệt.",
  CLAIM_DISCOUNT: "Mức giảm hoặc điều kiện ưu đãi chưa khớp dữ liệu đã duyệt.",
  CLAIM_FACTUAL: "Lời thoại có thông tin chưa được xác nhận trong dữ liệu sản phẩm đã duyệt.",
  CLAIM_IDENTITY: "Tên hoặc mã sản phẩm trong lời thoại chưa khớp dữ liệu đã duyệt.",
  CLAIM_CONTRADICTION: "Các phần của kịch bản có thông tin mâu thuẫn nhau.",
  // Also raised on text the owner wrote, so it says nothing about the AI and names no number.
  SPEECH_DURATION_SEGMENT:
    "Phần này nói dài hơn giới hạn của một phần. Bạn hãy rút ngắn hoặc tách thành hai phần.",
  SPEECH_DURATION_TOTAL: "Thời lượng toàn kịch bản nằm ngoài giới hạn kiểm tra.",
  REPETITION_LOCAL: "Một số cụm từ lặp quá nhiều trong cùng phần. Hãy đổi cách diễn đạt.",
  REPETITION_CROSS: "Một số cụm từ lặp quá nhiều giữa các phần. Hãy diễn đạt lại phần bị lặp.",
  REPETITION_CTA: "Lời mời mua hàng lặp quá nhiều trong phần này.",
  COVERAGE_REQUIRED: "Kịch bản còn thiếu thông tin bắt buộc của sản phẩm.",
  TRANSITION_ORDER: "Lời chuyển tiếp chưa phù hợp với thứ tự sản phẩm của phiên.",
  // Writer-side checks (lower-case codes). Said in plain words; the code itself is never shown.
  truncated: "Câu AI viết bị cắt giữa chừng. Phần này lấy nguyên từ thông tin sản phẩm.",
  coverage: "Lời AI viết còn thiếu chi tiết cần nói. Phần này lấy nguyên từ thông tin sản phẩm.",
  brand_repeat: "Lời AI viết nhắc tên thương hiệu quá nhiều lần; bạn có thể sửa lại.",
  foreign_script: "Lời AI viết lẫn chữ nước ngoài không đọc được; bạn có thể sửa lại.",
  hard_sell: "Lời AI viết thúc ép mua quá mạnh; bạn có thể sửa cho nhẹ nhàng hơn.",
  cta: "Lời mời mua hàng đặt sai chỗ trong phần này; bạn có thể sửa hoặc xóa câu đó.",
  semantic_budget_exhausted:
    "AI hết lượt thử. Phần này lấy nguyên từ thông tin sản phẩm và bạn có thể tự sửa.",
};

export function scriptGateMessage(ruleID?: string): string {
  if (ruleID && Object.hasOwn(labels, ruleID)) return labels[ruleID];
  const code = ruleID && /^[A-Z_]{1,64}$/.test(ruleID) ? ` (${ruleID})` : "";
  return `Lời thoại chưa đạt một kiểm tra của hệ thống${code}. Soạn lại phần có lỗi rồi kiểm tra lại.`;
}

export function gateViolationView(violation: { message?: string; rule_id?: string }): {
  text: string;
  snippet: string | null;
} {
  const match = violation.message?.match(/(["'])((?:\\.|(?!\1)[^\\])*)\1/);
  const quoted = match?.[2].replace(/\\([\\"'])/g, "$1").trim();
  const characters = Array.from(quoted || "");
  return {
    text: scriptGateMessage(violation.rule_id),
    snippet: characters.length > 120 ? `${characters.slice(0, 119).join("")}…` : quoted || null,
  };
}

// Older Runtime responses omit severity: those findings remain blocking errors.
export function splitGateViolations<T extends { message?: string; severity?: "error" | "warning" }>(
  violations: T[],
): { errors: T[]; warnings: T[] } {
  return {
    errors: violations.filter((violation) => violation.severity !== "warning"),
    warnings: violations.filter((violation) => violation.severity === "warning"),
  };
}
