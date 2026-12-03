export const facebookTesterMessage =
  "Tài khoản Facebook này chưa được thêm vào danh sách thử nghiệm của Livento. Hãy nhờ Livento thêm tài khoản của bạn làm người thử nghiệm, chấp nhận lời mời trong Facebook, rồi thử kết nối lại.";

export function facebookConnectionError(error: unknown) {
  const details = error && typeof error === "object" ? error : {};
  const text = [
    "code" in details ? details.code : "",
    "message" in details ? details.message : error,
  ]
    .join(" ")
    .toLowerCase();
  if (
    /app.{0,10}not.?active|feature.?unavailable|isn['’]?t available|not.?authori[sz]ed|app.{0,30}development|development.mode|missing.{0,20}(role|tester)|(?:role|tester).{0,20}(missing|required)|not.{0,15}(tester|developer)|app.{0,20}role/.test(
      text,
    )
  )
    return facebookTesterMessage;
  if (/permission|insufficient.scope|missing.scope/.test(text))
    return "Facebook chưa cấp đủ quyền. Hãy kết nối lại và cho phép Livento truy cập Trang bạn muốn dùng.";
  if (/cancel|user.denied|access_denied|denied.by.user/.test(text))
    return "Bạn đã hủy kết nối Facebook. Hãy thử lại khi bạn sẵn sàng.";
  if (/no.{0,20}eligible.{0,10}account/.test(text))
    return "Facebook chưa trả về Trang nào. Khi kết nối lại, hãy chọn Trang bạn muốn dùng. Nếu Trang thuộc tài khoản doanh nghiệp (Business), hãy cho phép cả quyền quản lý doanh nghiệp.";
  if (/no.{0,20}pages?|pages?.{0,20}(not.found|missing)|empty.pages|không.{0,15}trang/.test(text))
    return "Tài khoản này chưa quản lý Trang Facebook nào. Hãy dùng tài khoản quản lý Trang rồi kết nối lại.";
  return "Chưa thể kết nối Facebook. Hãy thử lại sau ít phút.";
}
