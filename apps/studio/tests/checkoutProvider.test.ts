import assert from "node:assert/strict";
import { test } from "node:test";
import * as checkout from "../src/customer/checkoutProvider.ts";
import { ApiError } from "../src/api/errors.ts";

test("legacy mode is scoped to actual 404/405 endpoint absence", () => {
  for (const status of [404, 405])
    assert.equal(
      checkout.isLegacyCapabilitiesError(new ApiError("missing", "NOT_FOUND", status)),
      true,
    );
  for (const status of [200, 400, 401, 403, 409, 429, 500, 502, 503])
    assert.equal(
      checkout.isLegacyCapabilitiesError(new ApiError("failed", "API_ERROR", status)),
      false,
    );
  for (const error of [new TypeError("network"), new Error("404"), { status: 404 }, null])
    assert.equal(checkout.isLegacyCapabilitiesError(error), false);
});

test("legacy checkout requires PayOS identity and HTTPS at an exact DNS boundary", () => {
  assert.equal(
    checkout.isTrustedLegacyCheckoutSession({
      provider: "payos",
      checkout_url: "https://pay.payos.vn/order",
    }),
    true,
  );
  for (const checkout_url of [
    "http://pay.payos.vn",
    "https://evilpayos.vn",
    "https://payos.vn.evil.com",
    "https://payos.vn:444",
    "https://user@payos.vn",
    "javascript:alert(1)",
  ])
    assert.equal(
      checkout.isTrustedLegacyCheckoutSession({ provider: "payos", checkout_url }),
      false,
    );
  assert.equal(
    checkout.isTrustedLegacyCheckoutSession({
      provider: "other",
      checkout_url: "https://pay.payos.vn",
    }),
    false,
  );
});

test("server suffixes authorize only HTTPS DNS hosts at a label boundary", () => {
  for (const url of [
    "https://gateway.example/x",
    "https://pay.gateway.example/x",
    "https://gateway.example:443/x",
  ]) {
    assert.equal(checkout.isTrustedCheckoutURL(url, [" .GATEWAY.example "]), true, url);
  }
  for (const url of [
    "http://gateway.example/x",
    "https://evilgateway.example",
    "https://gateway.example.evil.test",
    "https://user@gateway.example",
    "https://user:pass@gateway.example",
    "https://gateway.example:444",
    "https://127.0.0.1",
    "not a url",
  ]) {
    assert.equal(checkout.isTrustedCheckoutURL(url, ["gateway.example"]), false, url);
  }
  for (const suffix of [
    "",
    " ",
    "https://gateway.example",
    "gateway.example/x",
    "*.example",
    "user@gateway.example",
    "gateway.example:443",
    "gate way.example",
    "..gateway.example",
    "-bad.example",
    "gateway..example",
    "127.0.0.1",
    "[::1]",
  ]) {
    assert.equal(checkout.isTrustedCheckoutURL("https://gateway.example", [suffix]), false, suffix);
  }
  assert.equal(checkout.isTrustedCheckoutURL("https://gateway.example", []), false);
});

const provider = {
  id: "fixture-gateway",
  display_label: "Cổng kiểm thử",
  enabled: true,
  checkout_available: true,
  checkout_host_suffixes: ["gateway.example"],
};
const capabilities = {
  version: 1,
  observed_at: "2026-10-30T00:00:00Z",
  checkout_enabled: true,
  default_provider: provider.id,
  providers: [provider],
};
test("malformed capabilities never become legacy or enabled checkout", () => {
  for (const value of [
    null,
    {},
    { ...capabilities, providers: [null] },
    { ...capabilities, checkout_enabled: "true" },
    { ...capabilities, providers: [{ ...provider, checkout_host_suffixes: ["https://payos.vn"] }] },
  ])
    assert.throws(() => checkout.validatePaymentCapabilities(value));
  assert.equal(
    checkout.validatePaymentCapabilities({ ...capabilities, checkout_enabled: false })
      .checkout_enabled,
    false,
  );
  assert.equal(
    checkout.isTrustedCheckoutSession(
      { provider: "payos", checkout_url: "https://evil.com" },
      {
        ...capabilities,
        default_provider: "payos",
        providers: [{ ...provider, id: "payos", checkout_host_suffixes: ["evil.com"] }],
      },
    ),
    false,
  );
});
test("capability policy honors only a valid default and never selects the first provider", () => {
  assert.equal(checkout.defaultCheckoutProvider(capabilities), provider.id);
  assert.equal(checkout.defaultCheckoutProvider({ ...capabilities, default_provider: null }), "");
  assert.equal(
    checkout.defaultCheckoutProvider({ ...capabilities, default_provider: "missing" }),
    "",
  );
  for (const patch of [
    { enabled: false },
    { checkout_available: false },
    { display_label: " " },
    { id: " " },
    { checkout_host_suffixes: ["*.example"] },
  ]) {
    assert.deepEqual(
      checkout.availableCheckoutProviders({
        ...capabilities,
        providers: [{ ...provider, ...patch }],
      }),
      [],
    );
  }
  assert.deepEqual(
    checkout.availableCheckoutProviders({ ...capabilities, checkout_enabled: false }),
    [],
  );
});

test("pay button label: verified server label, exact PayOS fallback only for legacy payos", () => {
  const label = (
    selectedCapability: (typeof provider & object) | undefined,
    legacyPayOS: boolean,
    selectedProvider: string,
  ) => checkout.checkoutProviderLabel({ selectedCapability, legacyPayOS, selectedProvider });
  assert.equal(label(provider, false, provider.id), provider.display_label);
  assert.equal(label(undefined, true, "payos"), "PayOS");
  // A server label is never replaced by the fallback, and other providers never become PayOS.
  assert.equal(label({ ...provider, display_label: "Cổng khác" }, true, "payos"), "Cổng khác");
  for (const [legacy, id] of [
    [true, "momo"],
    [true, ""],
    [false, "payos"],
    [false, ""],
  ] as const)
    assert.equal(label(undefined, legacy, id), "");
  // Rejected capabilities (empty label) are not selectable, so no label can be derived for them.
  const rejected = { ...capabilities, providers: [{ ...provider, display_label: " " }] };
  assert.equal(
    label(
      checkout.availableCheckoutProviders(rejected).find((p) => p.id === provider.id),
      false,
      provider.id,
    ),
    "",
  );
});

test("session trust follows its own available capability", () => {
  const session = { provider: provider.id, checkout_url: "https://pay.gateway.example/x" };
  assert.equal(checkout.isTrustedCheckoutSession(session, capabilities), true);
  assert.equal(
    checkout.isTrustedCheckoutSession({ ...session, provider: "missing" }, capabilities),
    false,
  );
  assert.equal(
    checkout.isTrustedCheckoutSession(
      { ...session, checkout_url: "https://evil.example" },
      capabilities,
    ),
    false,
  );
  assert.equal(
    checkout.isTrustedCheckoutSession(session, { ...capabilities, checkout_enabled: false }),
    false,
  );
});

test("only checkout-enabled providers require labels and nonempty valid trusted hosts", () => {
  for (const id of ["momo", "payos"]) {
    for (const patch of [
      { display_label: "" },
      { display_label: " " },
      { checkout_host_suffixes: [] },
      { checkout_host_suffixes: ["https://payos.vn"] },
      { checkout_host_suffixes: ["payos.vn", "*.example"] },
    ])
      assert.throws(() =>
        checkout.validatePaymentCapabilities({
          ...capabilities,
          providers: [{ ...provider, id, ...patch }],
        }),
      );
  }
  for (const patch of [{ enabled: false }, { checkout_available: false }]) {
    const data = checkout.validatePaymentCapabilities({
      ...capabilities,
      providers: [{ ...provider, ...patch, display_label: "", checkout_host_suffixes: [] }],
    });
    assert.deepEqual(checkout.availableCheckoutProviders(data), []);
    assert.equal(checkout.defaultCheckoutProvider(data), "");
  }
  for (const patch of [{ id: "" }, { id: 42 }, { enabled: "false" }, { checkout_available: null }])
    assert.throws(() =>
      checkout.validatePaymentCapabilities({
        ...capabilities,
        providers: [
          {
            ...provider,
            enabled: false,
            checkout_available: false,
            display_label: "",
            checkout_host_suffixes: [],
            ...patch,
          },
        ],
      }),
    );
});
