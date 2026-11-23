import assert from "node:assert/strict";
import { test } from "node:test";
import { createProductsApi } from "../src/api/products.ts";

type Call = { path: string; method: string; body: unknown };

// A stand-in for ApiTransport that records what the product client sends, so the contract with
// the ai-host-service product routes (paths, verbs, field names) is pinned by a test.
function client(response: unknown = {}) {
  const calls: Call[] = [];
  const transport = {
    async request(path: string, options: { method?: string; body?: unknown } = {}) {
      calls.push({ path, method: options.method || "GET", body: options.body });
      return response;
    },
  };
  return { api: createProductsApi(transport as never), calls };
}

const T = "11111111-1111-4111-8111-111111111111";
const P = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const S = "44444444-4444-4444-8444-444444444444";

test("products are listed, created, updated and archived on the workspace products routes", async () => {
  const { api, calls } = client([]);
  await api.listProducts(T);
  await api.listProducts(T, true);
  await api.createProduct(T, { name: "Áo", price_vnd: 189000, stock: 5, status: "active" });
  await api.updateProduct(T, P, { price_vnd: 199000 });
  await api.archiveProduct(T, P);
  await api.getProduct(T, P);
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.path}`),
    [
      `GET /workspaces/${T}/products/`,
      `GET /workspaces/${T}/products/?include_archived=true`,
      `POST /workspaces/${T}/products/`,
      `PUT /workspaces/${T}/products/${P}`,
      `DELETE /workspaces/${T}/products/${P}`,
      `GET /workspaces/${T}/products/${P}`,
    ],
  );
  assert.deepEqual(calls[2].body, { name: "Áo", price_vnd: 189000, stock: 5, status: "active" });
  assert.deepEqual(calls[3].body, { price_vnd: 199000 });
});

test("a list that comes back null is an empty list", async () => {
  const { api } = client(null);
  assert.deepEqual(await api.listProducts(T), []);
});

test("claims are created with the API field names and approved with the wording that was read", async () => {
  const { api, calls } = client({});
  await api.createProductClaim(T, P, {
    claim_type: "feature",
    claim_text: "Áo cotton, có size S, M, L.",
  });
  await api.updateProductClaim(T, P, C, {
    status: "approved",
    expected_text: "Áo cotton, có size S, M, L.",
  });
  await api.updateProductClaim(T, P, C, { claim_text: "Áo cotton 100%." });
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.path}`),
    [
      `POST /workspaces/${T}/products/${P}/claims`,
      `PUT /workspaces/${T}/products/${P}/claims/${C}`,
      `PUT /workspaces/${T}/products/${P}/claims/${C}`,
    ],
  );
  assert.deepEqual(calls[0].body, {
    claim_type: "feature",
    claim_text: "Áo cotton, có size S, M, L.",
  });
  assert.deepEqual(calls[1].body, {
    status: "approved",
    expected_text: "Áo cotton, có size S, M, L.",
  });
  assert.deepEqual(calls[2].body, { claim_text: "Áo cotton 100%." });
});

test("a session's product set is read and replaced under /products/sessions", async () => {
  const { api, calls } = client({ session_id: S, product_ids: [], locked: false });
  await api.getSessionProducts(T, S);
  await api.setSessionProducts(T, S, [P]);
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.path}`),
    [`GET /workspaces/${T}/products/sessions/${S}`, `PUT /workspaces/${T}/products/sessions/${S}`],
  );
  assert.deepEqual(calls[1].body, { product_ids: [P] });
});

test("manual claim requests carry confirmed_risk at the top level after confirmation", async () => {
  const { api, calls } = client();
  const claim = { claim_type: "feature", claim_text: "Câu đã đọc lại.", confirmed_risk: true };
  const approval = {
    status: "approved" as const,
    expected_text: claim.claim_text,
    confirmed_risk: true,
  };
  await api.createProductClaim(T, P, claim);
  await api.updateProductClaim(T, P, C, approval);
  assert.deepEqual(
    calls.map((call) => call.body),
    [claim, approval],
  );
});
