import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readFileSync } from "node:fs";
import { parseAdminRevenueOrders } from "../src/features/platform-admin/contracts.ts";
import { revenueOrdersQueryString } from "../src/features/platform-admin/query.ts";
import { readAdminRevenueOrders } from "../src/features/platform-admin/client.ts";

const originalFetch = globalThis.fetch;
const from = "2026-10-01T00:00:00.000Z";
const to = "2026-10-08T00:00:00.000Z";
const query = {
  from,
  to,
  bucket: "day" as const,
  limit: 25,
  offset: 0,
  order_status: "paid" as const,
  credit_grant: "failed" as const,
};
const order = {
  order_id: "81000000-0000-4000-8000-000000000001",
  created_at: "2026-10-06T11:20:00.000Z",
  paid_at: "2026-10-06T11:21:00.000Z",
  status: "paid",
  amount_vnd: 990000,
  currency: "VND",
  provider: "payos",
  plan_code: "topup_60",
  product_kind: "topup",
  credit_grant_status: "failed",
  paid_after_expiry: false,
  merchant_id: "82000000-0000-4000-8000-000000000001",
  workspace_name: "Cửa hàng mẫu",
  customer_email_masked: "c***@e***.com",
};
const response = {
  window: { from, to },
  items: [order],
  total: 1,
  limit: 25,
  offset: 0,
  order_status: "paid",
  credit_grant: "failed",
  time_zone: "Asia/Ho_Chi_Minh",
  observed_at: to,
};

function jwt() {
  return `h.${Buffer.from(
    JSON.stringify({
      role: "platform_admin",
      token_type: "platform_admin",
      iss: "livento-platform-admin",
      aud: "livento-platform-admin-api",
      sub: "operator-a",
      exp: Math.floor(Date.now() / 1000) + 600,
    }),
  ).toString("base64url")}.s`;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("revenue orders parser accepts the reviewed API shape and rejects contact disclosure", () => {
  assert.deepEqual(parseAdminRevenueOrders(response).items[0], order);
  for (const malformed of [
    { ...response, items: [{ ...order, customer_id: "83000000-0000-4000-8000-000000000001" }] },
    { ...response, items: [{ ...order, email: "private@example.test" }] },
    { ...response, items: [{ ...order, customer_email_masked: "private@example.test" }] },
    { ...response, items: [{ ...order, amount_vnd: -1 }] },
    { ...response, items: [{ ...order, order_id: "not-a-uuid" }] },
    { ...response, unexpected: true },
  ])
    assert.throws(() => parseAdminRevenueOrders(malformed), /INVALID_RESPONSE/);
});

test("revenue orders client serializes the exact allowlisted query and validates filters before fetch", async () => {
  const seen: string[] = [];
  globalThis.fetch = async (url, init) => {
    seen.push(String(url));
    assert.equal(init?.method, "GET");
    assert.equal(init?.credentials, "omit");
    assert.equal(init?.cache, "no-store");
    return Response.json(response);
  };
  await readAdminRevenueOrders(jwt(), query, new AbortController().signal);
  assert.deepEqual(seen, [
    `/api/v1/platform-admin/revenue/orders?${new URLSearchParams({
      from,
      to,
      bucket: "day",
      limit: "25",
      offset: "0",
      order_status: "paid",
      credit_grant: "failed",
    })}`,
  ]);
  await assert.rejects(
    () =>
      readAdminRevenueOrders(
        jwt(),
        { ...query, order_status: "refunded" as never },
        new AbortController().signal,
      ),
    /INVALID_QUERY/,
  );
  assert.equal(seen.length, 1);
  assert.equal(
    revenueOrdersQueryString({ ...query, order_status: "", credit_grant: "" }),
    new URLSearchParams({ from, to, bucket: "day", limit: "25", offset: "0" }).toString(),
  );
});

test("revenue orders client rejects rows that do not satisfy the echoed filters", async () => {
  for (const wrong of [
    { ...order, status: "failed" },
    { ...order, credit_grant_status: "granted" },
  ]) {
    globalThis.fetch = async () => Response.json({ ...response, items: [wrong] });
    await assert.rejects(
      () => readAdminRevenueOrders(jwt(), query, new AbortController().signal),
      /MISMATCHED_RESPONSE_SCOPE/,
    );
  }
  globalThis.fetch = async () =>
    Response.json({ ...response, order_status: "", credit_grant: "", items: [order] });
  await readAdminRevenueOrders(
    jwt(),
    { ...query, order_status: "", credit_grant: "" },
    new AbortController().signal,
  );
});

test("revenue orders parser rejects out-of-enum values and bad dates", () => {
  for (const malformed of [
    { ...response, items: [{ ...order, status: "refunded" }] },
    { ...response, items: [{ ...order, credit_grant_status: "maybe" }] },
    { ...response, items: [{ ...order, product_kind: "gift" }] },
    { ...response, items: [{ ...order, currency: "USD" }] },
    { ...response, items: [{ ...order, created_at: "yesterday" }] },
    { ...response, order_status: "refunded" },
  ])
    assert.throws(() => parseAdminRevenueOrders(malformed), /INVALID_RESPONSE/);
});

test("revenue orders panel renders semantic table controls, Vietnamese labels and inert text", () => {
  const source = readFileSync(
    new URL("../src/features/platform-admin/views/RevenueOrdersPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /Giao dịch gần đây/);
  assert.match(source, /Đã thanh toán nhưng chưa cộng phút và lượt/);
  assert.match(source, /order_status: "paid", credit_grant: "failed"/);
  assert.match(source, /<DataTable/);
  assert.match(source, /Tạo đơn \(giờ Việt Nam\)/);
  assert.match(source, /productKinds = \{ plan: "Gói", topup: "Nạp thêm phút" \}/);
  assert.match(source, /state\.data\.offset \+ state\.data\.limit >= state\.data\.total/);
  assert.match(source, /Trang trước/);
  assert.match(source, /Trang sau/);
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
});
