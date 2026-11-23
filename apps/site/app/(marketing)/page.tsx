import { existsSync } from "node:fs";
import { join } from "node:path";
import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { publicFAQs, publicHomepageSchema, routePaths } from "@livento/web-contract";
import { headers } from "next/headers";
import { CinematicMedia } from "@/components/home/CinematicMedia";
import { DemoSaasMedia } from "@/components/home/DemoSaasMedia";
import { LiventoVisual } from "@/components/home/LiventoVisual";
import { PlanCredits } from "@/components/PlanCredits";
import { migrationHref } from "@/lib/legacy";

export const metadata: Metadata = {
  title: "Người dẫn AI livestream bán hàng trên Facebook",
  description:
    "Chọn Người dẫn AI, nghe thử giọng nói, chuẩn bị kịch bản và vận hành Facebook Live. Gói phút có hạn dùng rõ ràng.",
};

const commerceMoments = [
  {
    number: "01",
    title: "Sản phẩm trở thành bối cảnh kể chuyện",
    body: "Tập hợp thông tin cần giới thiệu để Người dẫn AI bám đúng nội dung đã chuẩn bị.",
  },
  {
    number: "02",
    title: "Một Người dẫn AI cho mỗi phiên",
    body: "Chọn diện mạo, nghe thử giọng nói và kiểm tra từng phần trước khi bắt đầu phát.",
  },
  {
    number: "03",
    title: "Facebook Live là điểm phát được hỗ trợ",
    body: "Kết nối quyền truy cập, kiểm tra điểm phát và theo dõi trạng thái trong LIVENTO Studio.",
  },
];

const workflow = [
  ["Chuẩn bị sản phẩm", "Thêm thông tin sản phẩm và nội dung cần giới thiệu."],
  ["Chọn một Người dẫn AI", "Nghe thử giọng nói, kiểm tra từng phần kịch bản."],
  ["Kết nối Facebook", "Kiểm tra quyền truy cập, điểm phát và xem trước."],
  ["Theo dõi phiên live", "Giữ nội dung, bình luận và trạng thái phát trong tầm kiểm soát."],
];

const resources = [
  {
    type: "Hướng dẫn",
    title: "Chuẩn bị dữ liệu sản phẩm",
    body: "Tổ chức giá, thông tin và nội dung đã xác nhận trước khi tạo kịch bản.",
    href: "/tro-giup",
  },
  {
    type: "Vận hành",
    title: "Kiểm tra trước khi phát",
    body: "Rà soát Người dẫn AI, giọng nói, kịch bản và điểm phát trong một luồng rõ ràng.",
    href: "/tro-giup",
  },
  {
    type: "Hỗ trợ",
    title: "Trao đổi cùng LIVENTO",
    body: "Nhận hỗ trợ về mức sẵn sàng, nội dung và quy trình vận hành phù hợp.",
    href: migrationHref(routePaths.contact),
  },
];

export default async function HomePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // Preserve the existing cinematic until the exact DEMO SAAS media is installed.
  const demoSaasReady = ["livento-demo-saas-homepage.mp4", "livento-demo-saas-poster.webp"].every(
    (name) => existsSync(join(process.cwd(), "public", "assets", "livento", "film", name)),
  );

  return (
    <main className="public-p1 cinematic-home" id="main-content" tabIndex={-1}>
      <script
        nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(publicHomepageSchema).replace(/</g, "\\u003c"),
        }}
      />

      <section
        className="cinematic-scene cinematic-hero"
        id="khoanh-khac"
        data-scene="hero"
        aria-labelledby="home-title"
      >
        {demoSaasReady ? (
          <DemoSaasMedia mode="hero" className="cinematic-hero__media" />
        ) : (
          <CinematicMedia mediaId="hero-cinematic" className="cinematic-hero__media" />
        )}
        <div className="cinematic-hero__veil" aria-hidden="true" />
        <div className="shell-container cinematic-hero__content">
          <div className="cinematic-hero__copy">
            <p className="cinematic-kicker">LIVENTO · Facebook-first AI commerce</p>
            <h1 id="home-title">Người dẫn AI cho phiên live Facebook.</h1>
            <p className="cinematic-hero__lead">
              Chuẩn bị sản phẩm, giọng nói và kịch bản trước khi phát trong LIVENTO Studio.
            </p>
            <div className="hero-actions">
              <Link className="button button-primary button-large" href={routePaths.register}>
                Tạo tài khoản
              </Link>
              <a className="button button-secondary button-large" href="#the-gioi-thuong-mai">
                Khám phá hành trình
              </a>
            </div>
            <p className="hero-price-note">Gói phút có hạn dùng rõ ràng, xem bảng giá bên dưới.</p>
          </div>

          <dl className="cinematic-hero__truth-rail" aria-label="Phạm vi sản phẩm hiện tại">
            <div>
              <dt>Điểm phát</dt>
              <dd>Facebook Live</dd>
            </div>
            <div>
              <dt>Người dẫn</dt>
              <dd>Một Người dẫn AI mỗi phiên</dd>
            </div>
            <div>
              <dt>Chuẩn bị</dt>
              <dd>Sản phẩm · giọng nói · kịch bản</dd>
            </div>
          </dl>
        </div>
      </section>

      <section
        className="cinematic-scene commerce-world"
        id="the-gioi-thuong-mai"
        data-scene="commerce-world"
        aria-labelledby="commerce-title"
      >
        <div className="shell-container commerce-world__intro">
          <p className="cinematic-kicker">Cảnh 02 · Commerce World</p>
          <h2 id="commerce-title">Một thế giới được dựng từ chính câu chuyện sản phẩm.</h2>
          <p>
            Hình ảnh không đứng bên cạnh nội dung. Chúng tạo thành sân khấu để sản phẩm, Người dẫn
            AI và quy trình phát được hiểu trong cùng một mạch.
          </p>
        </div>
        <div className="shell-container commerce-world__story">
          <div className="commerce-world__canvas">
            <LiventoVisual
              assetId="world-luminous-cloud-stage"
              className="commerce-world__world"
              sizes="(min-width: 1024px) 68vw, 100vw"
            />
            <div className="commerce-world__products" aria-label="Các ngành hàng minh họa">
              <LiventoVisual
                assetId="product-beauty-stilllife"
                sizes="(min-width: 1024px) 22vw, 46vw"
              />
              <LiventoVisual
                assetId="product-fashion-stilllife"
                sizes="(min-width: 1024px) 22vw, 46vw"
              />
              <LiventoVisual
                assetId="product-multi-category-showroom"
                sizes="(min-width: 1024px) 28vw, 92vw"
                showDisclosure
              />
            </div>
          </div>
          <div className="commerce-world__chapters">
            {commerceMoments.map((moment) => (
              <article key={moment.number}>
                <span>{moment.number}</span>
                <h3>{moment.title}</h3>
                <p>{moment.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        className="cinematic-scene host-stage"
        id="san-khau-ai"
        data-scene="ai-host-stage"
        aria-labelledby="host-stage-title"
      >
        <div className="shell-container host-stage__heading">
          <p className="cinematic-kicker">Cảnh 03 · Pinned AI Host / Product Stage</p>
          <h2 id="host-stage-title">Từ nhiều ngành hàng, giữ một nhịp vận hành rõ ràng.</h2>
          <p>
            Người dẫn và sản phẩm dưới đây là hình ảnh minh họa. Mỗi phiên hiện dùng một Người dẫn
            AI và được kiểm tra trước khi phát.
          </p>
        </div>
        <div className="shell-container host-stage__story">
          <div className="host-stage__media">
            <div className="host-stage__screen">
              {demoSaasReady ? (
                <DemoSaasMedia mode="story" className="host-stage__cinematic" />
              ) : (
                <CinematicMedia
                  mediaId="product-studio-cinematic"
                  className="host-stage__cinematic"
                />
              )}
            </div>
            {demoSaasReady ? (
              <p className="host-stage__demo-note">
                DEMO SAAS là phim do LIVENTO cung cấp. Nhấn phát trên video để xem trọn nội dung và
                nghe âm thanh. Phiên bản trên đầu trang tự phát không tiếng.
              </p>
            ) : null}
            <div hidden={demoSaasReady}>
              <p className="host-stage__film-note">
                Phim minh họa, không có âm thanh: chọn sản phẩm và mã chốt, AI soạn kịch bản để bạn
                duyệt, chọn Người dẫn AI, giọng nói và sân khấu, rồi phát trên Facebook Live. Người
                xem bình luận mã như “Chốt A12” để chốt đơn; bạn theo dõi bình luận và mã chốt trong
                Studio mà không cần thuê người dẫn cho mỗi phiên.
              </p>
            </div>
            <div className="host-stage__filmstrip">
              <LiventoVisual assetId="hero-beauty-host" sizes="16vw" />
              <LiventoVisual assetId="hero-fashion-host" sizes="16vw" />
              <LiventoVisual assetId="hero-food-host" sizes="16vw" />
              <LiventoVisual assetId="hero-home-kitchen-host" sizes="16vw" />
              <LiventoVisual assetId="hero-tech-host" sizes="16vw" />
            </div>
          </div>
          <div className="host-stage__chapters">
            <article>
              <span>Chọn</span>
              <h3>Đặt Người dẫn AI vào đúng bối cảnh</h3>
              <p>
                Chọn một Người dẫn AI phù hợp với nội dung và nghe thử giọng trước khi tiếp tục.
              </p>
            </article>
            <article>
              <span>Soạn</span>
              <h3>Biến dữ liệu sản phẩm thành kịch bản có thể kiểm tra</h3>
              <p>Chia nội dung thành từng phần để người vận hành đọc lại và điều chỉnh.</p>
            </article>
            <article>
              <span>Phát</span>
              <h3>Kết nối Facebook khi mọi phần đã sẵn sàng</h3>
              <p>Kiểm tra quyền truy cập, điểm phát và bản xem trước trước khi bắt đầu.</p>
            </article>
          </div>
        </div>
      </section>

      <section
        className="cinematic-scene workflow-transformation"
        id="quy-trinh"
        data-scene="workflow-transformation"
        aria-labelledby="workflow-title"
      >
        <div className="shell-container workflow-transformation__layout">
          <div className="workflow-transformation__map">
            <LiventoVisual
              assetId="world-fashion-showroom"
              className="workflow-transformation__world"
              sizes="(min-width: 1024px) 48vw, 100vw"
            />
            <LiventoVisual
              assetId="assistant-orb-energy"
              className="workflow-transformation__orb"
              sizes="(min-width: 1024px) 16vw, 36vw"
            />
            <div className="workflow-transformation__map-copy">
              <span>01 → 04</span>
              <strong>Một đường đi, bốn điểm kiểm tra.</strong>
            </div>
          </div>
          <div className="workflow-transformation__copy">
            <p className="cinematic-kicker">Cảnh 04 · Workflow Transformation</p>
            <h2 id="workflow-title">Từ ý tưởng bán hàng đến phiên live đầu tiên.</h2>
            <p className="workflow-transformation__lead">
              Mỗi bước có việc cần làm rõ ràng. Bạn kiểm tra nội dung trước khi bắt đầu phát.
            </p>
            <ol className="workflow-transformation__steps">
              {workflow.map(([title, body], index) => (
                <li key={title}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <h3>{title}</h3>
                    <p>{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section
        className="cinematic-scene cinematic-pricing"
        id="bang-gia"
        data-scene="pricing-landscape"
        aria-labelledby="pricing-title"
      >
        <LiventoVisual
          assetId="world-luminous-terrace"
          className="cinematic-pricing__world"
          sizes="100vw"
        />
        <div className="cinematic-pricing__veil" aria-hidden="true" />
        <div className="shell-container cinematic-pricing__content">
          <div className="cinematic-pricing__heading">
            <p className="cinematic-kicker">Cảnh 05 · Pricing Landscape</p>
            <h2 id="pricing-title">Chọn gói cho shop của bạn.</h2>
            <p>Phút live, lượt ảnh và lượt video tính riêng.</p>
          </div>
          <PlanCredits />
        </div>
      </section>

      <section
        className="cinematic-scene knowledge-trust"
        id="kien-thuc"
        data-scene="knowledge-trust"
        aria-labelledby="knowledge-title"
      >
        <LiventoVisual
          assetId="world-cloud-pavilion"
          className="knowledge-trust__world"
          sizes="100vw"
        />
        <div className="shell-container knowledge-trust__layout">
          <div className="knowledge-trust__intro">
            <p className="cinematic-kicker">Cảnh 06 · Knowledge / Trust</p>
            <h2 id="knowledge-title">Hiểu rõ trước khi bắt đầu.</h2>
            <p>
              Kiến thức vận hành, điều khoản phút live và hỗ trợ đều nằm trong tầm với—không cần dựa
              vào lời hứa hay số liệu chưa được xác minh.
            </p>
          </div>
          <div className="knowledge-trust__assistant">
            <LiventoVisual
              assetId="assistant-chat-panel"
              sizes="(min-width: 1024px) 46vw, 92vw"
              showDisclosure
            />
            <LiventoVisual
              assetId="assistant-orb-soft"
              className="knowledge-trust__assistant-orb"
              sizes="(min-width: 1024px) 14vw, 34vw"
            />
          </div>
          <div className="knowledge-trust__resources">
            {resources.map((resource) => (
              <a href={resource.href} key={resource.title}>
                <span>{resource.type}</span>
                <h3>{resource.title}</h3>
                <p>{resource.body}</p>
                <ArrowUpRight aria-hidden="true" size={20} />
              </a>
            ))}
          </div>
          <div className="knowledge-trust__faq" id="cau-hoi">
            {publicFAQs.map(({ question, answer }) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section
        className="cinematic-scene final-cinematic-close"
        id="bat-dau"
        data-scene="final-close"
        aria-labelledby="final-title"
      >
        <LiventoVisual
          assetId="world-midnight-portal"
          className="final-cinematic-close__portal"
          sizes="100vw"
        />
        <LiventoVisual
          assetId="world-starry-terrace"
          className="final-cinematic-close__stars"
          sizes="(min-width: 1024px) 50vw, 100vw"
        />
        <div className="final-cinematic-close__veil" aria-hidden="true" />
        <div className="shell-container final-cinematic-close__content">
          <LiventoVisual
            assetId="assistant-orb-hero"
            className="final-cinematic-close__orb"
            sizes="(min-width: 1024px) 22vw, 52vw"
          />
          <div>
            <p className="cinematic-kicker">Cảnh 07 · Final Cinematic Close</p>
            <h2 id="final-title">Đưa Người dẫn AI đầu tiên của bạn lên sóng.</h2>
            <p>
              Chuẩn bị sản phẩm, kịch bản và điểm phát Facebook trong một quy trình có hướng dẫn.
            </p>
            <div className="final-cinematic-close__actions">
              <Link className="button button-primary button-large" href={routePaths.studio}>
                Mở Studio
              </Link>
              <Link className="button button-secondary button-large" href={routePaths.register}>
                Tạo tài khoản
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
