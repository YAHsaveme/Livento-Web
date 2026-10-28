import { publicFAQs } from "@livento/web-contract";

export function FAQSection() {
  return (
    <section className="site-section public-faq" id="cau-hoi" aria-labelledby="faq-title">
      <div className="site-container public-faq-layout">
        <div>
          <h2 id="faq-title">Hiểu rõ trước khi bắt đầu.</h2>
          <p>
            Còn câu hỏi về phiên live của bạn? <a href="/tro-giup">Xem hướng dẫn</a> hoặc{" "}
            <a href="/lien-he">liên hệ LIVENTO</a>.
          </p>
        </div>
        <div>
          {publicFAQs.map(({ question, answer }) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
