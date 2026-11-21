import React from "react";
import { createRoot } from "react-dom/client";
import { OrderTrackingBlock } from "../../src/components/OrderTrackingBlock";
import { api } from "../../src/api";
import { parseClosers, parseTracking } from "../../src/features/order-tracking/adapter";
import contract from "../../tests/fixtures/orderTracking/contract.json";
import "@livento/web-contract/tokens.scss";
import "../../src/styles.scss";
import "../../src/studio-experience.scss";
import "../../src/site/site.scss";
import "../../src/styles/_p1-console.scss";
import "../../src/styles/_customer-ready.scss";
import "../../src/styles/_ui-polish.scss";
import "@livento/web-contract/brand.scss";

// ?scenario=default|empty|error-then-ok|error-stale|truncated   ?role=owner|operator   ?theme=light|dark
// The API is stubbed here; DELETE calls are recorded on window.__deletes (never real data).
const query = new URL(location.href).searchParams;
const scenario = query.get("scenario") || "default";
const canErase = query.get("role") === "owner";
document.documentElement.dataset.theme = query.get("theme") || "dark";

const row = (i: number, over: Record<string, unknown> = {}) => ({
  id: `c${i}`,
  platform: "facebook",
  author_id: `100${i}`,
  author_name: `Nguyễn Thị Hoàng Lan Anh Rất Dài Tên Số ${i} ${"x".repeat(i === 1 ? 40 : 0)}`,
  author_hidden: false,
  code: "A01",
  product_name: "Serum dưỡng ẩm phục hồi da ban đêm cho da nhạy cảm",
  quantity: i,
  closed_at: "2026-11-18T03:04:05Z",
  comment_url: `https://www.facebook.com/p/1?comment_id=${i}`,
  video_offset_seconds: i === 1 ? 24 : null,
  profile_url: `https://www.facebook.com/100${i}`,
  ...over,
});
let rows: Array<Record<string, unknown>> =
  scenario === "empty"
    ? []
    : [
        row(1),
        row(2),
        row(3, {
          author_id: null,
          author_name: null,
          author_hidden: true,
          profile_url: null,
        }),
        row(4, { profile_url: null }),
      ];
if (scenario === "truncated") rows = Array.from({ length: 5 }, (_, i) => row(i + 1));

const body = () => {
  const hidden = rows.filter((r) => r.author_hidden).length;
  return {
    closers: rows,
    summary: {
      closings: rows.length,
      hidden,
      distinct_people: rows.length - hidden,
      quantity_total: rows.reduce((n, r) => n + (r.quantity as number), 0),
      hidden_rate: rows.length ? hidden / rows.length : 0,
    },
    truncated: scenario === "truncated",
    retention_days: 90,
  };
};

const w = window as unknown as { __deletes: string[]; __closerGets: number };
w.__deletes = [];
w.__closerGets = 0;
api.getOrderTracking = async () => parseTracking(contract.tracking_people);
api.getOrderClosers = async () => {
  w.__closerGets += 1;
  if (scenario === "error-then-ok" && w.__closerGets === 1)
    throw Object.assign(new Error("down"), { status: 503 });
  // Stale: the first read works, every later one fails (the last list must stay on screen).
  if (scenario === "error-stale" && w.__closerGets > 1)
    throw Object.assign(new Error("down"), { status: 503 });
  return parseClosers(body());
};
api.deleteOrderClosers = async (_t: string, _s: string, authorID?: string) => {
  w.__deletes.push(authorID ?? "*");
  const before = rows.length;
  rows = authorID ? rows.filter((r) => r.author_id !== authorID) : [];
  return before - rows.length;
};

createRoot(document.getElementById("root") as HTMLElement).render(
  <div className="app-shell app-shell-studio">
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 12 }}>
      <OrderTrackingBlock
        tenantID="tenant-fixture"
        sessionID="session-fixture"
        poll={scenario === "error-stale"}
        canErase={canErase}
      />
    </main>
  </div>,
);
