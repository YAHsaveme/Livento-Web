/* LIVENTO homepage films — deterministic timeline.
 *
 * Every visual property is a pure function of the time `t` passed to window.__seek(t).
 * There are no CSS transitions, animation loops or wall-clock reads, so a
 * frame-by-frame renderer produces identical output on every run.
 *
 * Cuts:
 *   story  — 33 s informative film (what LIVENTO does, set-up, going live, advantages, CTA).
 *   hero   — 12 s text-free ambient loop of a live session, used behind the homepage headline.
 */
(() => {
  "use strict";

  const query = new URLSearchParams(location.search);
  const CUT = query.get("cut") === "hero" ? "hero" : "story";
  const PORTRAIT = query.get("o") === "portrait";
  const W = PORTRAIT ? 1080 : 1920;
  const H = PORTRAIT ? 1920 : 1080;
  const DURATION = CUT === "hero" ? 12 : 33;
  const AVATAR_FPS = 30;
  const AVATAR_FRAMES = Number(query.get("avatarFrames") || 0);

  document.documentElement.style.setProperty("--W", `${W}px`);
  document.documentElement.style.setProperty("--H", `${H}px`);
  document.body.classList.add(PORTRAIT ? "portrait" : "landscape", `cut-${CUT}`);

  /* ---------------- math ---------------- */
  const TAU = Math.PI * 2;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, p) => a + (b - a) * p;
  const ease = {
    linear: (p) => p,
    outCubic: (p) => 1 - (1 - p) ** 3,
    inCubic: (p) => p ** 3,
    inOutCubic: (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
    outExpo: (p) => (p >= 1 ? 1 : 1 - 2 ** (-10 * p)),
    inOutSine: (p) => -(Math.cos(Math.PI * p) - 1) / 2,
    outBack: (p) => {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2;
    },
  };
  const prog = (t, a, b, e = ease.outCubic) => e(clamp((t - a) / (b - a)));
  /** 0 → 1 between a..a+inDur, 1 → 0 between b-outDur..b. */
  const window01 = (t, a, b, inDur = 0.6, outDur = 0.5, e = ease.outCubic) =>
    Math.min(prog(t, a, a + inDur, e), 1 - prog(t, b - outDur, b, ease.inCubic));
  const mod = (x, m) => ((x % m) + m) % m;

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let r = Math.imul(a ^ (a >>> 15), 1 | a);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, html) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html !== undefined) node.innerHTML = html;
    return node;
  };

  /** Applies opacity / transform / blur in one place so every element animates the same way. */
  function put(node, { o = 1, x = 0, y = 0, s = 1, r = 0, blur = 0 } = {}) {
    node.style.opacity = o.toFixed(4);
    node.style.visibility = o <= 0.001 ? "hidden" : "visible";
    node.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${s.toFixed(4)}) rotate(${r.toFixed(3)}deg)`;
    node.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "";
  }

  function box(node, { left, top, width, height }) {
    if (left !== undefined) node.style.left = `${left}px`;
    if (top !== undefined) node.style.top = `${top}px`;
    if (width !== undefined) node.style.width = `${width}px`;
    if (height !== undefined) node.style.height = `${height}px`;
  }

  /** Splits text (with **bold** spans) into word spans for kinetic typography. */
  function kinetic(node, text) {
    node.classList.add("kinetic");
    node.innerHTML = "";
    const words = [];
    const parts = text.split(/(\*\*[^*]+\*\*)/).filter(Boolean);
    for (const part of parts) {
      const bold = part.startsWith("**");
      const clean = bold ? part.slice(2, -2) : part;
      for (const token of clean.split(/(\s+)/).filter(Boolean)) {
        if (/^\s+$/.test(token)) {
          node.append(document.createTextNode(" "));
          continue;
        }
        const span = el("span", "w");
        if (bold) span.append(el("b", "", token));
        else span.textContent = token;
        node.append(span);
        words.push(span);
      }
    }
    return words;
  }

  function animateWords(words, t, start, end, { stagger = 0.055, dur = 0.8, lift = 46 } = {}) {
    words.forEach((word, i) => {
      const p = prog(t, start + i * stagger, start + i * stagger + dur, ease.outExpo);
      const q =
        end === undefined ? 0 : prog(t, end - 0.55 + i * 0.015, end + i * 0.015, ease.inCubic);
      put(word, {
        o: p * (1 - q),
        y: (1 - p) * lift - q * lift * 0.6,
        blur: (1 - p) * 10 + q * 8,
      });
    });
  }

  /* ---------------- layout ---------------- */
  const LAYOUT = PORTRAIT
    ? {
        cap: { x: 90, y: 150, w: 900, size: 84, sub: 38 },
        products: { left: 70, top: 1010, width: 940 },
        stage3d: { left: 70, top: 430, width: 940, height: 560 },
        script: { left: 46, top: 760, width: 988 },
        phone: { h: 1180, x: 540, y: 660 },
        phoneLive: { x: 380, s: 0.92 },
        toolbar: { left: 70, top: 560, dir: "row" },
        connect: { left: 270, top: 560 },
        monitor: { left: 700, top: 980, width: 350 },
        ben: { x: 90, w: 900, size: 64, ic: 120, rows: [650, 980, 1310], kicker: 520 },
        end: { w: 920, size: 86, ctaY: 1250 },
        intro: { lineW: 900 },
        hero: { phoneH: 1240, phoneX: 540, phoneY: 470 },
      }
    : {
        cap: { x: 130, y: 300, w: 720, size: 76, sub: 32 },
        products: { left: 940, top: 650, width: 840 },
        stage3d: { left: 940, top: 90, width: 840, height: 540 },
        script: { left: 890, top: 190, width: 930 },
        phone: { h: 880, x: 1240, y: 100 },
        phoneLive: { x: 1180, s: 1 },
        toolbar: { left: 1540, top: 300, dir: "column" },
        connect: { left: 1480, top: 150 },
        monitor: { left: 1480, top: 300, width: 380 },
        ben: { x: 300, w: 1320, size: 62, ic: 112, rows: [330, 530, 730], kicker: 230 },
        end: { w: 1500, size: 82, ctaY: 690 },
        intro: { lineW: 1500 },
        hero: { phoneH: 900, phoneX: 1340, phoneY: 90 },
      };

  const root = document.documentElement.style;
  root.setProperty("--capX", `${LAYOUT.cap.x}px`);
  root.setProperty("--capY", `${LAYOUT.cap.y}px`);
  root.setProperty("--capW", `${LAYOUT.cap.w}px`);
  root.setProperty("--capSize", `${LAYOUT.cap.size}px`);
  root.setProperty("--subSize", `${LAYOUT.cap.sub}px`);
  root.setProperty("--benX", `${LAYOUT.ben.x}px`);
  root.setProperty("--benW", `${LAYOUT.ben.w}px`);
  root.setProperty("--benSize", `${LAYOUT.ben.size}px`);
  root.setProperty("--benIc", `${LAYOUT.ben.ic}px`);
  root.setProperty("--endW", `${LAYOUT.end.w}px`);
  root.setProperty("--endSize", `${LAYOUT.end.size}px`);
  root.setProperty("--ctaY", `${LAYOUT.end.ctaY}px`);

  const phoneSpec = CUT === "hero" ? LAYOUT.hero : null;
  const phH = phoneSpec ? phoneSpec.phoneH : LAYOUT.phone.h;
  const phW = Math.round((phH * 9) / 16);
  const phX = (phoneSpec ? phoneSpec.phoneX : LAYOUT.phone.x) - phW / 2;
  const phY = phoneSpec ? phoneSpec.phoneY : LAYOUT.phone.y;
  root.setProperty("--phW", `${phW}px`);
  root.setProperty("--phH", `${phH}px`);
  root.setProperty("--phX", `${phX}px`);
  root.setProperty("--phY", `${phY}px`);
  root.setProperty("--u", `${((phW - 28) / 480).toFixed(4)}px`);

  /* ---------------- content ---------------- */
  const CAPTIONS = [
    {
      at: 3.5,
      end: 8.5,
      kicker: "01 · Sản phẩm",
      title: "Chọn **sản phẩm** cho phiên live.",
      sub: "Mỗi sản phẩm có một mã chốt riêng.",
    },
    {
      at: 8.5,
      end: 13.5,
      kicker: "02 · Kịch bản",
      title: "AI soạn kịch bản. **Bạn duyệt** từng phần.",
      sub: "Người dẫn AI bám theo nội dung bạn đã duyệt.",
    },
    {
      at: 13.5,
      end: 18.6,
      kicker: "03 · Sân khấu",
      title: "Chọn **người dẫn AI,** giọng nói và sân khấu.",
      sub: "Đặt nền, lớp phủ và thẻ mã chốt.",
    },
    {
      at: 18.6,
      end: 25.4,
      kicker: "04 · Lên sóng",
      title: "Phát trên **Facebook Live.**",
      sub: "Người xem bình luận mã để chốt đơn. Bạn theo dõi trong Studio.",
    },
  ];

  const PRODUCTS = [
    { img: "product-beauty-stilllife", name: "Bộ dưỡng da", cat: "Mỹ phẩm", code: "A12" },
    { img: "product-fashion-stilllife", name: "Áo sơ mi lụa", cat: "Thời trang", code: "B07" },
    {
      img: "product-multi-category-showroom",
      name: "Tai nghe không dây",
      cat: "Điện tử",
      code: "C03",
      zoom: true,
    },
  ];

  const SCRIPT_TEXT =
    "Chào cả nhà! Hôm nay mình giới thiệu bộ dưỡng da mã A12. Ai muốn giữ hàng thì bình luận “Chốt A12” nhé.";
  const SCRIPT_PARTS = ["Mở đầu", "Giới thiệu A12", "Giới thiệu B07", "Hỏi đáp", "Kết phiên"];

  const TOOLS = ["Nền", "Người dẫn", "Giọng nói", "Sản phẩm", "Mã chốt"];

  // Illustrative viewer comments. Names are generic; nothing here is a real customer.
  const STORY_COMMENTS = [
    { at: 20.2, who: "Lan Anh", text: "Chốt A12", order: "A12" },
    { at: 20.9, who: "Minh Tú", text: "Da dầu dùng được không ạ?" },
    { at: 21.6, who: "Quốc Huy", text: "Chốt A12 x2", order: "A12 ×2" },
    { at: 22.3, who: "Bảo Ngọc", text: "Vào link lạ nhận quà ngay", spam: true },
    { at: 23.0, who: "Thu Hà", text: "Chốt B07", order: "B07" },
    { at: 23.7, who: "Gia Bảo", text: "Có giao nhanh không shop?" },
    { at: 24.4, who: "Hoài An", text: "Chốt A12", order: "A12" },
  ];

  const HERO_COMMENTS = [
    { who: "Lan Anh", text: "Chốt A12", order: "A12" },
    { who: "Minh Tú", text: "Da dầu dùng được không ạ?" },
    { who: "Quốc Huy", text: "Chốt A12 x2", order: "A12 ×2" },
    { who: "Thu Hà", text: "Chốt B07", order: "B07" },
    { who: "Gia Bảo", text: "Có giao nhanh không shop?" },
    { who: "Hoài An", text: "Chốt A12", order: "A12" },
  ];

  const BENEFITS = [
    {
      text: "Không cần **thuê người dẫn** cho mỗi phiên.",
      icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>',
    },
    {
      text: "**Bạn duyệt** kịch bản trước khi lên sóng.",
      icon: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
    },
    {
      text: "Theo dõi **bình luận và mã chốt** ngay trong Studio.",
      icon: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>',
    },
  ];

  const AVATAR_COLORS = [
    "#b3cde0",
    "#7fd6a4",
    "#f2c063",
    "#ff8a80",
    "#7fa6cf",
    "#eef4f9",
    "#c9b8ff",
  ];

  /* ---------------- build DOM ---------------- */
  const stage = $("stage");
  const world = $("world");
  const cursor = $("cursor");
  stage.append($("ghost"), cursor); // drag ghost and cursor live in screen space, above the camera-moved world

  const capNodes = CAPTIONS.map((cap) => {
    const node = el("div", "cap");
    const kicker = el("div", "kicker");
    const line = el("i");
    kicker.append(line, el("span", "", cap.kicker));
    const h2 = el("h2");
    const p = el("p");
    node.append(kicker, h2, p);
    $("captions").append(node);
    return {
      cap,
      node,
      kicker,
      line,
      words: kinetic(h2, cap.title),
      subWords: kinetic(p, cap.sub),
    };
  });

  const introWords = kinetic($("introLine"), "Người dẫn AI cho phiên live **Facebook**");
  box($("introLine"), { width: LAYOUT.intro.lineW });
  $("introLine").style.marginLeft = `${-LAYOUT.intro.lineW / 2}px`;
  const introLetters = (() => {
    const word = $("introWord");
    const text = word.textContent;
    word.textContent = "";
    return [...text].map((ch) => {
      const span = el("span", "", ch);
      span.style.display = "inline-block";
      word.append(span);
      return span;
    });
  })();

  box($("products"), LAYOUT.products);
  const stage3d = $("prod3d");
  stage3d.width = LAYOUT.stage3d.width;
  stage3d.height = LAYOUT.stage3d.height;
  box(stage3d, LAYOUT.stage3d);
  const ctx3d = stage3d.getContext("2d");
  const productNodes = PRODUCTS.map((product) => {
    const node = el("div", "product");
    node.innerHTML = `
      <div class="thumb"><img src="../../public/assets/livento/visual/${product.img}.webp" alt="" /></div>
      <div class="meta"><strong>${product.name}</strong><span>${product.cat}</span></div>
      <span class="code">Mã ${product.code}</span>
      <span class="check">✓</span>`;
    if (product.zoom) {
      const img = node.querySelector("img");
      img.style.transformOrigin = "31% 44%";
      img.style.transform = "scale(2.6)";
    }
    $("productList").append(node);
    return { node, check: node.querySelector(".check") };
  });

  box($("script"), LAYOUT.script);
  const partNodes = SCRIPT_PARTS.map((label, i) => {
    const li = el("li", i === 1 ? "on" : "");
    const st = el("span", i === 0 ? "st done" : "st", i === 0 ? "✓" : "");
    li.append(st, el("span", "", label));
    $("scriptParts").append(li);
    return { li, st };
  });

  const toolbar = $("toolbar");
  toolbar.style.flexDirection = LAYOUT.toolbar.dir;
  box(toolbar, { left: LAYOUT.toolbar.left, top: LAYOUT.toolbar.top });
  const toolNodes = TOOLS.map((label) => {
    const node = el("div", "tool");
    const ok = el("span", "ok", "✓");
    node.append(el("span", "", label), ok);
    toolbar.append(node);
    return { node, ok };
  });

  box($("connect"), { left: LAYOUT.connect.left, top: LAYOUT.connect.top });
  box($("monitor"), LAYOUT.monitor);
  if (PORTRAIT) $("monitor").style.padding = "26px 26px";

  const waveBars = Array.from({ length: 22 }, () => {
    const bar = el("i");
    $("wave").append(bar);
    return bar;
  });

  function buildComment(c, i) {
    const node = el("div", `cmt${c.order ? " order" : ""}`);
    const av = el(
      "span",
      "av",
      c.who
        .split(" ")
        .map((p) => p[0])
        .join(""),
    );
    av.style.background = AVATAR_COLORS[i % AVATAR_COLORS.length];
    const bubble = el("span", "bubble");
    bubble.append(el("b", "", c.who), document.createTextNode(c.text));
    node.append(av, bubble);
    let flag = null;
    if (c.spam) {
      flag = el("span", "flag", "Đã ẩn");
      node.append(flag);
    }
    $("comments").append(node);
    return { c, node, bubble, flag };
  }

  const ROW = ((phW - 28) / 480) * 44;

  let commentNodes = [];
  let heroCommentNodes = [];
  if (CUT === "story")
    commentNodes = STORY_COMMENTS.map((c, i) => ({ ...buildComment(c, i), at: c.at }));
  else {
    // Three stacked cycles keep the comment column periodic across the loop seam.
    for (let cycle = -2; cycle <= 0; cycle += 1)
      HERO_COMMENTS.forEach((c, i) =>
        heroCommentNodes.push({
          ...buildComment(c, i),
          at: cycle * DURATION + 0.4 + (i * DURATION) / HERO_COMMENTS.length,
        }),
      );
  }

  const orderNodes = STORY_COMMENTS.filter((c) => c.order).map((c) => {
    const node = el("div", "ord");
    node.append(el("b", "", c.order), el("span", "", c.who));
    $("orders").append(node);
    return { c, node };
  });

  const benNodes = BENEFITS.map((b, i) => {
    const node = el("div", "ben");
    node.style.top = `${LAYOUT.ben.rows[i]}px`;
    const ic = el("div", "ic", b.icon);
    const tx = el("div", "tx");
    node.append(ic, tx);
    $("benefits").append(node);
    return { node, ic, words: kinetic(tx, b.text) };
  });
  const benKicker = el("div", "ben-kicker", "Vì sao chọn LIVENTO");
  benKicker.style.top = `${LAYOUT.ben.kicker}px`;
  $("benefits").append(benKicker);

  const endWords = kinetic($("endTitle"), "Đưa **Người dẫn AI** của bạn lên sóng.");

  const FLOATERS = PORTRAIT
    ? [
        { text: "Kịch bản đã duyệt", tick: true, x: 70, y: 380, k: 1, ph: 0.2 },
        { text: "Giọng Việt", x: 720, y: 600, k: 2, ph: 0.6 },
        { text: "Facebook Live · đã kết nối", tick: true, x: 300, y: 1780, k: 1, ph: 0.45 },
      ]
    : [
        { text: "Kịch bản đã duyệt", tick: true, x: 1560, y: 230, k: 1, ph: 0.2 },
        { text: "Giọng Việt · Trúc Ly", x: 1000, y: 430, k: 2, ph: 0.6 },
        { text: "Facebook Live · đã kết nối", tick: true, x: 1480, y: 830, k: 1, ph: 0.45 },
      ];
  const floaterNodes =
    CUT === "hero"
      ? FLOATERS.map((f) => {
          const node = el("div", "floater glass");
          if (f.tick) node.append(el("span", "tick", "✓"));
          node.append(el("span", "", f.text));
          box(node, { left: f.x, top: f.y });
          $("floaters").append(node);
          return { f, node };
        })
      : [];

  /* ---------------- background field ---------------- */
  const field = $("field");
  field.width = W;
  field.height = H;
  const ctx = field.getContext("2d");
  const rand = rng(20261123);
  const PARTICLES = Array.from({ length: PORTRAIT ? 70 : 90 }, () => ({
    x: rand() * W,
    y: rand() * H,
    r: 0.8 + rand() * 2.2,
    k: 1 + Math.floor(rand() * 2), // integer laps per loop → periodic
    ph: rand(),
    tw: 1 + Math.floor(rand() * 4),
  }));

  function drawField(t) {
    const loop = t / DURATION;
    ctx.clearRect(0, 0, W, H);
    // Perspective floor grid gliding toward the viewer.
    const horizon = H * (PORTRAIT ? 0.62 : 0.66);
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = "rgba(179, 205, 224, 0.16)";
    ctx.lineWidth = 1;
    const vx = W * 0.6;
    for (let i = -18; i <= 18; i += 1) {
      ctx.beginPath();
      ctx.moveTo(vx + i * 14, horizon);
      ctx.lineTo(vx + i * W * 0.16, H + 40);
      ctx.stroke();
    }
    const lanes = 12;
    const shift = mod(loop * 3, 1); // three lanes per loop
    for (let j = 0; j < lanes; j += 1) {
      const d = (j + shift) / lanes;
      const y = horizon + (H - horizon) * d * d;
      ctx.globalAlpha = 0.5 * d;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();
    // Rising particles.
    for (const p of PARTICLES) {
      const y = mod(p.y - loop * p.k * H, H);
      const x = p.x + Math.sin(TAU * (loop * p.k + p.ph)) * 18;
      const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(TAU * (loop * p.tw * 3 + p.ph)));
      ctx.beginPath();
      ctx.fillStyle = `rgba(179, 205, 224, ${a.toFixed(3)})`;
      ctx.arc(x, y, p.r, 0, TAU);
      ctx.fill();
    }
  }

  function drawBackground(t) {
    const a = TAU * (t / DURATION);
    put($("glowA"), {
      x: W * 0.52 + Math.cos(a) * 160 - 450,
      y: H * 0.18 + Math.sin(a) * 90 - 450,
    });
    put($("glowB"), {
      x: W * 0.12 + Math.sin(a * 2) * 120 - 350,
      y: H * 0.7 + Math.cos(a) * 80 - 350,
    });
    put($("glowC"), {
      o: 0.9,
      x: W * 0.82 + Math.cos(a + 1) * 100 - 300,
      y: H * 0.78 + Math.sin(a * 2) * 70 - 300,
    });
    put($("beamA"), { x: W * 0.55 + Math.sin(a) * 140, r: 18 + Math.sin(a) * 4, o: 0.9 });
    put($("beamB"), { x: W * 0.8 + Math.cos(a) * 120, r: -14 + Math.cos(a) * 3, o: 0.7 });
    drawField(t);
  }

  /* ---------------- avatar ---------------- */
  const avatar = $("avatar");
  async function setAvatar(t) {
    if (!AVATAR_FRAMES) return;
    const index = Math.min(AVATAR_FRAMES - 1, Math.max(0, Math.round(t * AVATAR_FPS)));
    const src = `./.cache/avatar/f${String(index + 1).padStart(4, "0")}.png`;
    if (avatar.dataset.src === src) return;
    avatar.src = src;
    avatar.dataset.src = src;
    await avatar.decode();
  }

  /* ---------------- shared live-stage animation ---------------- */
  function animateWave(t, energy) {
    waveBars.forEach((bar, i) => {
      // Integer cycles per loop keep the hero waveform seamless.
      const f1 = Math.round(DURATION * (1.3 + (i % 5) * 0.37));
      const f2 = Math.round(DURATION * (0.6 + (i % 3) * 0.21));
      const v =
        0.5 +
        0.5 *
          Math.sin((TAU * f1 * t) / DURATION + i * 1.7) *
          Math.sin((TAU * f2 * t) / DURATION + i);
      const centre = 1 - Math.abs(i - 10.5) / 13;
      bar.style.transform = `scaleY(${(0.14 + energy * centre * (0.25 + 0.75 * Math.abs(v))).toFixed(3)})`;
    });
  }

  function layoutComments(t, list) {
    list.forEach((item, i) => {
      const age = t - item.at;
      if (age < 0) {
        put(item.node, { o: 0 });
        return;
      }
      const enter = prog(age, 0, 0.45, ease.outExpo);
      let lift = 0;
      for (let j = i + 1; j < list.length; j += 1)
        lift += prog(t - list[j].at, 0, 0.45, ease.outCubic);
      const fade = 1 - clamp((lift - 2.6) / 1.2);
      put(item.node, {
        o: enter * fade,
        y: (1 - enter) * ROW * 0.7 - lift * ROW,
        x: (1 - enter) * -12,
      });
      if (item.flag) {
        const hide = prog(age, 0.7, 1.0);
        put(item.flag, { o: hide, s: mix(0.6, 1, ease.outBack(hide)) });
        item.bubble.style.filter = hide > 0.01 ? `blur(${(hide * 5).toFixed(2)}px)` : "";
        item.bubble.style.opacity = String(1 - hide * 0.55);
      }
    });
  }

  /* ---------------- STORY ---------------- */
  function story(t) {
    // Camera: a slow breathing drift plus a gentle push inside every beat.
    const beatPush = [3.5, 8.5, 13.5, 18.6, 25.4, 29.4].reduce(
      (acc, start, i, arr) => (t >= start ? (t - start) / ((arr[i + 1] ?? 33) - start) : acc),
      0,
    );
    const cam = 1 + 0.018 * ease.inOutSine(clamp(beatPush));
    put(world, {
      s: cam,
      x: Math.sin((TAU * t) / DURATION) * 10,
      y: Math.cos((TAU * t) / DURATION) * 6,
    });

    // Intro 0 – 3.6
    const introOut = prog(t, 3.0, 3.7, ease.inCubic);
    const ring = prog(t, 0.25, 2.4, ease.outExpo);
    put($("introRing"), { o: (1 - prog(t, 0.9, 2.4)) * ring, s: 0.4 + ring * 1.6 });
    const logo = prog(t, 0.2, 1.3, ease.outExpo);
    put($("introLogo"), {
      o: logo * (1 - introOut),
      s: mix(0.6, 1, logo) + introOut * 0.3,
      y: -introOut * 60,
      blur: (1 - logo) * 12 + introOut * 10,
    });
    introLetters.forEach((letter, i) => {
      const p = prog(t, 0.7 + i * 0.06, 1.5 + i * 0.06, ease.outExpo);
      put(letter, { o: p * (1 - introOut), y: (1 - p) * 30 - introOut * 50, blur: (1 - p) * 8 });
    });
    animateWords(introWords, t, 1.5, 3.6, { stagger: 0.07 });

    // Captions
    capNodes.forEach(({ cap, kicker, line, words, subWords }) => {
      const on = window01(t, cap.at, cap.end, 0.6, 0.55);
      put(kicker, { o: on, x: (1 - prog(t, cap.at, cap.at + 0.7, ease.outExpo)) * -30 });
      line.style.transform = `scaleX(${prog(t, cap.at + 0.1, cap.at + 0.9, ease.outExpo).toFixed(3)})`;
      animateWords(words, t, cap.at + 0.15, cap.end, { stagger: 0.05 });
      animateWords(subWords, t, cap.at + 0.75, cap.end, { stagger: 0.025, dur: 0.6, lift: 24 });
    });

    // 01 Products 3.6 – 8.6
    const pIn = prog(t, 3.7, 4.5, ease.outExpo);
    const pOut = prog(t, 8.0, 8.7, ease.inCubic);
    put($("products"), {
      o: pIn * (1 - pOut),
      y: (1 - pIn) * 70,
      s: 0.72 * (mix(0.94, 1, pIn) + pOut * 0.06),
      blur: pOut * 12,
    });
    // Procedural 3D product: spins, squeezes and drips on its own; camera orbits and dollies separately.
    const stIn = prog(t, 3.7, 4.4, ease.outExpo);
    put(stage3d, { o: stIn * (1 - pOut), s: mix(0.96, 1, stIn), blur: pOut * 12 });
    if (stIn > 0 && pOut < 1)
      window.LiventoProduct3D.draw(ctx3d, t - 3.7, stage3d.width, stage3d.height);
    productNodes.forEach(({ node, check }, i) => {
      const a = 4.2 + i * 0.5;
      const p = prog(t, a, a + 0.8, ease.outExpo);
      put(node, { o: p, x: (1 - p) * 140, blur: (1 - p) * 8 });
      const c = prog(t, a + 0.9, a + 1.3);
      put(check, { o: c, s: ease.outBack(c) });
    });

    // 02 Script 8.6 – 13.6
    const sIn = prog(t, 8.7, 9.5, ease.outExpo);
    const sOut = prog(t, 13.0, 13.7, ease.inCubic);
    put($("script"), {
      o: sIn * (1 - sOut),
      y: (1 - sIn) * 70,
      s: mix(0.94, 1, sIn) + sOut * 0.06,
      blur: sOut * 12,
    });
    const typed = Math.floor(SCRIPT_TEXT.length * prog(t, 9.3, 11.5, ease.linear));
    const caretOn = typed < SCRIPT_TEXT.length || Math.floor(t * 2.5) % 2 === 0;
    $("scriptText").innerHTML =
      SCRIPT_TEXT.slice(0, typed).replace(/(A12)/g, "<b>$1</b>") +
      (caretOn && t < 12.2 ? '<span class="caret"></span>' : "");
    const approved = t >= 12.15;
    $("approve").className = approved ? "approve done" : "approve";
    $("approve").textContent = approved ? "✓ Đã duyệt" : "Duyệt phần này";
    const press = prog(t, 11.95, 12.1) * (1 - prog(t, 12.1, 12.35));
    put($("approve"), {
      s: 1 - press * 0.08 + (approved ? (1 - prog(t, 12.15, 12.6, ease.outBack)) * 0.1 : 0),
    });
    partNodes[1].st.className = approved ? "st done" : "st";
    partNodes[1].st.textContent = approved ? "✓" : "";

    // Cursor for approval (screen space)
    const cIn = window01(t, 10.9, 12.9, 0.4, 0.4);
    if (cIn > 0) {
      const target = $("approve").getBoundingClientRect();
      const p = prog(t, 11.0, 11.9, ease.inOutCubic);
      const sx = target.left + target.width * 0.6 + mix(-260, 0, p);
      const sy = target.top + target.height * 0.55 + mix(-180, 0, p) - Math.sin(p * Math.PI) * 40;
      put(cursor, { o: cIn, x: sx, y: sy, s: 1 - press * 0.15 });
    }

    // 03 Stage 13.6 – 18.6 and 04 Live 18.6 – 25.4
    const phIn = prog(t, 13.8, 14.8, ease.outExpo);
    const phOut = prog(t, 25.0, 25.9, ease.inCubic);
    const live = prog(t, 18.8, 19.8, ease.inOutCubic);
    const liveShift = (LAYOUT.phoneLive.x - LAYOUT.phone.x) * live;
    const liveScale = mix(1, LAYOUT.phoneLive.s, live);
    put($("phone"), {
      o: phIn * (1 - phOut),
      y: (1 - phIn) * 120 + phOut * -40,
      x: liveShift - phOut * (PORTRAIT ? 0 : 200),
      s: mix(0.9, 1, phIn) * liveScale * (1 - phOut * 0.12),
      r: (1 - phIn) * 4,
      blur: phOut * 10,
    });
    // Stage building blocks appear one by one, matching the toolbar.
    const steps = [14.6, 15.4, 16.2, 17.0, 17.8];
    const bgP = prog(t, steps[0], steps[0] + 0.7);
    put($("phoneBg"), { o: bgP, s: mix(1.25, 1.05, bgP) + Math.sin(t * 0.4) * 0.01 });
    const avP = prog(t, steps[1], steps[1] + 0.9, ease.outExpo);
    put(avatar, { o: avP, x: -avatar.offsetWidth / 2, y: (1 - avP) * 80, s: mix(0.92, 1, avP) });
    put($("aiTag"), { o: prog(t, steps[1] + 0.4, steps[1] + 0.9) });
    const voP = prog(t, steps[2], steps[2] + 0.6, ease.outExpo);
    put($("voice"), { o: voP, x: (1 - voP) * -40 });
    animateWave(t, voP * (0.55 + 0.45 * Math.abs(Math.sin(t * 2.1))));
    const opP = prog(t, steps[3], steps[3] + 0.7, ease.outExpo);
    put($("overlayProduct"), { o: opP, x: (1 - opP) * -60 });
    const ocP = prog(t, steps[4] + 0.55, steps[4] + 1.0);
    const pulse = t > 20 ? 1 + 0.035 * Math.max(0, Math.sin((t - 20) * 3.2)) : 1;
    put($("orderCard"), { o: ocP, s: mix(0.7, 1, ease.outBack(ocP)) * pulse });

    put(toolbar, {
      o: window01(t, 14.3, 19.0, 0.6, 0.5),
      x: (1 - prog(t, 14.3, 15.0, ease.outExpo)) * (PORTRAIT ? 0 : 60),
      y: (1 - prog(t, 14.3, 15.0, ease.outExpo)) * (PORTRAIT ? -30 : 0),
    });
    toolNodes.forEach(({ node, ok }, i) => {
      const active = t >= steps[i] - 0.3 && t < steps[i] + 0.6;
      node.className = active ? "tool on" : "tool";
      put(ok, { o: prog(t, steps[i] + 0.5, steps[i] + 0.8) });
    });

    // Drag-and-drop of the order-code card from the toolbar onto the stage.
    const dragA = steps[4] - 0.1;
    const dragP = prog(t, dragA, dragA + 0.7, ease.inOutCubic);
    const ghostOn = window01(t, dragA - 0.1, dragA + 0.85, 0.2, 0.25);
    if (ghostOn > 0) {
      const from = toolNodes[4].node.getBoundingClientRect();
      const to = $("orderCard").getBoundingClientRect();
      const gx = mix(from.left, to.left + to.width / 2 - 90, dragP);
      const gy = mix(from.top, to.top + to.height / 2 - 32, dragP) - Math.sin(dragP * Math.PI) * 60;
      put($("ghost"), { o: ghostOn * 0.9, x: gx, y: gy, r: Math.sin(dragP * Math.PI) * -4 });
      $("ghost").style.left = "0px";
      $("ghost").style.top = "0px";
      put(cursor, { o: ghostOn, x: gx + 120, y: gy + 30 });
    } else {
      put($("ghost"), { o: 0 });
      if (cIn <= 0) put(cursor, { o: 0 });
    }

    // 04 Live
    const conn = window01(t, 18.7, 25.2, 0.5, 0.5);
    put($("connect"), {
      o: conn * (1 - prog(t, 20.6, 21.0)),
      y: (1 - prog(t, 18.7, 19.3, ease.outExpo)) * -30,
    });
    const connected = t >= 19.5;
    $("connectState").textContent = connected
      ? "Đã kết nối · sẵn sàng phát"
      : "Đang kiểm tra kết nối…";
    $("connectState").className = connected ? "ok" : "";
    const liveOn = prog(t, 19.6, 20.0, ease.outBack);
    put($("liveBadge"), { o: clamp(liveOn), s: mix(0.6, 1, liveOn) });
    $("liveBadge").querySelector("i").style.opacity = Math.floor(t * 2) % 2 === 0 ? "1" : "0.35";
    put($("fbBadge"), { o: prog(t, 19.8, 20.2) });
    layoutComments(t, commentNodes);

    const monIn = prog(t, 20.6, 21.4, ease.outExpo);
    const monOut = prog(t, 25.0, 25.6, ease.inCubic);
    put($("monitor"), { o: monIn * (1 - monOut), x: (1 - monIn) * 60, blur: monOut * 8 });
    orderNodes.forEach(({ c, node }) => {
      const p = prog(t, c.at + 0.35, c.at + 0.85, ease.outExpo);
      put(node, { o: p, x: (1 - p) * 30 });
      node.style.display = t >= c.at + 0.35 ? "flex" : "none";
    });

    // 05 Benefits 25.4 – 29.4
    put(benKicker, {
      o: window01(t, 25.6, 29.3, 0.5, 0.5),
      x: (1 - prog(t, 25.6, 26.2, ease.outExpo)) * -30,
    });
    benNodes.forEach(({ ic, words }, i) => {
      const a = 25.8 + i * 0.75;
      const p = prog(t, a, a + 0.7, ease.outBack);
      const q = prog(t, 28.8, 29.4, ease.inCubic);
      put(ic, { o: clamp(p) * (1 - q), s: mix(0.4, 1, p) });
      animateWords(words, t, a + 0.1, 29.4, { stagger: 0.04 });
    });

    // 06 End card 29.4 – 33
    const eIn = prog(t, 29.5, 30.4, ease.outExpo);
    const eOut = prog(t, 32.2, 32.9, ease.inCubic);
    put($("endLogo"), {
      o: eIn * (1 - eOut),
      s: mix(0.7, 1, eIn),
      blur: (1 - eIn) * 10 + eOut * 10,
    });
    put($("endWord"), {
      o: prog(t, 29.8, 30.6) * (1 - eOut),
      y: (1 - prog(t, 29.8, 30.6, ease.outExpo)) * 20,
    });
    animateWords(endWords, t, 30.0, 32.9, { stagger: 0.06 });
    const ctaP = prog(t, 30.8, 31.4, ease.outBack);
    put($("cta"), {
      o: clamp(ctaP) * (1 - eOut),
      s: mix(0.8, 1, ctaP),
      x: -$("cta").offsetWidth / 2,
    });
    $("cta").querySelector("i").style.transform =
      `translateX(${mix(-160, $("cta").offsetWidth + 40, prog(t, 31.5, 32.3, ease.inOutCubic)).toFixed(1)}px) skewX(-20deg)`;

    put($("disclosure"), { o: window01(t, 3.6, 29.4, 0.6, 0.6) * 0.9 });
  }

  /* ---------------- HERO (seamless ambient loop) ---------------- */
  function hero(t) {
    const a = (TAU * t) / DURATION;
    put(world, { s: 1.01 + 0.012 * Math.sin(a), x: Math.sin(a) * 14, y: Math.cos(a) * 8 });
    put($("phone"), { o: 1, y: Math.sin(a) * 10, r: Math.sin(a) * 0.6 });
    put($("phoneBg"), { o: 1, s: 1.06 + Math.sin(a) * 0.02 });
    put(avatar, { o: 1, x: -avatar.offsetWidth / 2 });
    for (const id of ["aiTag", "voice", "overlayProduct", "fbBadge", "liveBadge"])
      put($(id), { o: 1 });
    $("liveBadge").querySelector("i").style.opacity = Math.floor(t * 2) % 2 === 0 ? "1" : "0.35";
    animateWave(t, 0.6 + 0.4 * Math.abs(Math.sin(a * 6)));
    put($("orderCard"), { o: 1, s: 1 + 0.035 * Math.max(0, Math.sin(a * 3)) });
    layoutComments(t, heroCommentNodes);
    floaterNodes.forEach(({ f, node }) => {
      put(node, { o: 1, y: Math.sin(TAU * (f.k * (t / DURATION) + f.ph)) * 14 });
    });
    put($("disclosure"), { o: 0.9 });
  }

  /* ---------------- entry points ---------------- */
  for (const id of [
    "intro",
    "products",
    "script",
    "connect",
    "monitor",
    "benefits",
    "endcard",
    "captions",
    "toolbar",
    "ghost",
    "cursor",
  ])
    if (CUT === "hero") $(id).style.display = "none";

  window.__film = { cut: CUT, portrait: PORTRAIT, width: W, height: H, duration: DURATION };
  window.__seek = async (t) => {
    drawBackground(t);
    await setAvatar(t);
    if (CUT === "hero") hero(t);
    else story(t);
  };
  window.__ready = (async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter((img) => img.src)
        .map((img) => img.decode().catch(() => undefined)),
    );
    await window.__seek(0);
    return window.__film;
  })();
})();
