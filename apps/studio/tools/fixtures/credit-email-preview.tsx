import { creditConversionText, formatCredit } from "@livento/web-contract";

// Local presentation reference for the API email batch. No email is sent by this fixture.
export function CreditEmailPreview() {
  return (
    <main style={{ maxWidth: 600, padding: 24, margin: "0 auto" }}>
      <article aria-label="Xem trước email credit sắp hết">
        <h1>Credit sắp hết</h1>
        <p>Workspace: Shop của Anh</p>
        <p>Số dư: {formatCredit(270000)} credit</p>
        <p>{creditConversionText}</p>
        <a href="/studio?module=usage#nap-them-credit">Nạp thêm credit</a>
      </article>
      <hr />
      <article aria-label="Xem trước email cộng credit">
        <h2>Đã cộng {formatCredit(299999)} credit</h2>
        <p>Workspace: Shop của Anh</p>
        <p>Số dư: {formatCredit(569999)} credit</p>
        <a href="/studio">Về Studio</a>
      </article>
      <hr />
      <article aria-label="Xem trước email credit phiên">
        <h2>Kết quả phiên live</h2>
        <p>Credit tạm tính: {formatCredit(270000)} credit</p>
        <p>Số liệu sẽ được cập nhật sau đối soát.</p>
      </article>
    </main>
  );
}
