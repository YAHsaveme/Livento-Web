import { useEffect, useState } from "react";
import {
  findHelpArticles,
  helpCategories,
  routePaths,
  type HelpCategory,
} from "@livento/web-contract";

export function HelpCenterContent() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<HelpCategory>("Tất cả");
  const [linkedArticle, setLinkedArticle] = useState("");
  useEffect(() => {
    function followLink() {
      setLinkedArticle(window.location.hash.slice(1));
      setQuery("");
      setCategory("Tất cả");
    }
    followLink();
    window.addEventListener("hashchange", followLink);
    return () => window.removeEventListener("hashchange", followLink);
  }, []);
  useEffect(() => {
    if (linkedArticle) document.getElementById(linkedArticle)?.scrollIntoView({ block: "start" });
  }, [linkedArticle]);
  const articles = findHelpArticles(query, category);
  return (
    <section className="help-center" id="noi-dung-tro-giup" aria-labelledby="help-title">
      <header className="help-center-heading">
        <p className="help-eyebrow">Hướng dẫn sử dụng Livento</p>
        <h1 id="help-title">Trung tâm trợ giúp</h1>
        <p>
          Từ lần đăng nhập đầu tiên đến khi kết thúc buổi live. Tìm hướng dẫn bạn cần, theo từng
          bước.
        </p>
      </header>
      <div className="help-search">
        <label htmlFor="help-search">Bạn cần hỗ trợ việc gì?</label>
        <input
          id="help-search"
          type="search"
          maxLength={200}
          placeholder="Ví dụ: xác minh email, credit, xuất dữ liệu"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <small>
          Tìm được cả tiếng Việt không dấu. Nội dung tìm kiếm chỉ được xử lý trên thiết bị.
        </small>
      </div>
      <nav className="help-categories" aria-label="Chủ đề trợ giúp">
        {helpCategories.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={category === item}
            onClick={() => setCategory(item)}
          >
            {item}
          </button>
        ))}
      </nav>
      <p className="help-results-count" role="status">
        {articles.length} hướng dẫn{query.trim() ? " phù hợp" : ""}
      </p>
      <div className="help-articles">
        {articles.map((article) => (
          <details
            id={article.id}
            key={article.id}
            open={linkedArticle === article.id || undefined}
          >
            <summary>
              <span>
                <small>{article.category}</small>
                <strong>{article.title}</strong>
              </span>
            </summary>
            <div className="help-article-body">
              <p>{article.summary}</p>
              <ol>
                {article.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <div className="help-article-links">
                <a href={article.action.href}>
                  {article.action.label} <span aria-hidden="true">→</span>
                </a>
                <a
                  href={`${routePaths.help}#${article.id}`}
                  aria-label={`Liên kết đến hướng dẫn: ${article.title}`}
                >
                  Liên kết mục này
                </a>
              </div>
            </div>
          </details>
        ))}
      </div>
      {articles.length === 0 && (
        <div className="help-empty">
          <h2>Chưa tìm thấy hướng dẫn phù hợp</h2>
          <p>Thử từ khóa ngắn hơn hoặc xem tất cả chủ đề.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategory("Tất cả");
            }}
          >
            Xem tất cả hướng dẫn
          </button>
        </div>
      )}
      <aside className="help-contact">
        <h2>Vẫn cần người hỗ trợ?</h2>
        <p>
          Gửi mô tả vấn đề, mã phiên hoặc mã đơn nếu có. Không gửi mật khẩu, mã xác nhận hay thông
          tin thẻ.
        </p>
        <a href={routePaths.contact}>
          Liên hệ đội Livento <span aria-hidden="true">→</span>
        </a>
      </aside>
    </section>
  );
}
