import { creditConversionText, formatCredit } from "@livento/web-contract";

// Local presentation reference for the API email batch. No email is sent by this fixture.
export function CreditEmailPreview() {
  return (
    <main style={{ maxWidth: 600, padding: 24, margin: "0 auto" }}>
      <article aria-label="Xem trước email số dư sắp hết">
        <h1>Số dư sắp hết</h1>
        <p>Workspace: Shop của Anh</p>
        <p>Số dư: {formatCredit(270000)} phút</p>
        <p>{creditConversionText}</p>
        <a href="/studio?module=usage#nap-them-credit">Mua thêm</a>
      </article>
      <hr />
      <article aria-label="Xem trước email cộng số dư">
        <h2>Đã cộng {formatCredit(299999)} phút</h2>
        <p>Workspace: Shop của Anh</p>
        <p>Số dư: {formatCredit(569999)} phút</p>
        <a href="/studio">Về Studio</a>
      </article>
      <hr />
      <article aria-label="Xem trước email phiên live">
        <h2>Kết quả phiên live</h2>
        <p>Phút live tạm tính: {formatCredit(270000)} phút</p>
        <p>Số liệu sẽ được cập nhật sau đối soát.</p>
      </article>
    </main>
  );
}
