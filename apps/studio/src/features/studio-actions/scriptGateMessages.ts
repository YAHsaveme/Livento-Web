const labels: Record<string, string> = {
  CLAIM_PRICE: "Giá trong lời thoại chưa khớp dữ liệu sản phẩm đã duyệt.",
  CLAIM_DISCOUNT: "Mức giảm hoặc điều kiện ưu đãi chưa khớp dữ liệu đã duyệt.",
  CLAIM_FACTUAL: "Lời thoại có thông tin chưa được xác nhận trong dữ liệu sản phẩm đã duyệt.",
  CLAIM_IDENTITY: "Tên hoặc mã sản phẩm trong lời thoại chưa khớp dữ liệu đã duyệt.",
  CLAIM_CONTRADICTION: "Các phần của kịch bản có thông tin mâu thuẫn nhau.",
  SPEECH_DURATION_SEGMENT: "Độ dài phần này nằm ngoài giới hạn kiểm tra.",
  SPEECH_DURATION_TOTAL: "Thời lượng toàn kịch bản nằm ngoài giới hạn kiểm tra.",
  REPETITION_LOCAL: "Một số cụm từ lặp quá nhiều trong cùng phần. Hãy đổi cách diễn đạt.",
  REPETITION_CROSS: "Một số cụm từ lặp quá nhiều giữa các phần. Hãy diễn đạt lại phần bị lặp.",
  REPETITION_CTA: "Lời mời mua hàng lặp quá nhiều trong phần này.",
  COVERAGE_REQUIRED: "Kịch bản còn thiếu thông tin bắt buộc của sản phẩm.",
  TRANSITION_ORDER: "Lời chuyển tiếp chưa phù hợp với thứ tự sản phẩm của phiên.",
};

export function scriptGateMessage(ruleID?: string): string {
  if (ruleID && labels[ruleID]) return labels[ruleID];
  const code = ruleID && /^[A-Z_]{1,64}$/.test(ruleID) ? ` (${ruleID})` : "";
  return `Lời thoại chưa đạt một kiểm tra của hệ thống${code}. Soạn lại phần có lỗi rồi kiểm tra lại.`;
}
