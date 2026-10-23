// P0-FB-015: a P0 session (selected from server data only, see isP0Execution)
// accepts no direct text. Viewer comments reach the AI only after moderation;
// the API answers 409 DIRECT_INPUT_DISABLED for events, chat, ingest, say and attach.
export const DIRECT_INPUT_DISABLED_NOTICE =
  "Phiên AI P0 không cho nhập lời dẫn trực tiếp. Người dẫn AI chỉ nói nội dung đã duyệt và bình luận đã qua kiểm duyệt.";
