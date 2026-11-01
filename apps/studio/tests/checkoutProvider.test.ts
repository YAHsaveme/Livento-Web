import assert from "node:assert/strict";
import { test } from "node:test";
import {
  availableCheckoutProviders,
  defaultCheckoutProvider,
  isTrustedCheckoutSession,
  isTrustedCheckoutURL,
} from "../src/customer/checkoutProvider.ts";
import type { PaymentCapabilities } from "../src/customer/types.ts";

// Recovery note: the historical 3ca2dad version of this file is not recoverable from D: history.
// This test exercises the exact recovered checkoutProvider.ts contract (capability-driven providers).
const provider = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  display_label: id.toUpperCase(),
  enabled: true,
  checkout_available: true,
  checkout_host_suffixes: [`${id}.vn`],
  ...overrides,
});
const capabilities = (providers: unknown[], overrides: Record<string, unknown> = {}) =>
  ({
    checkout_enabled: true,
    default_provider: "payos",
    providers,
    ...overrides,
  }) as unknown as PaymentCapabilities;

test("a checkout address is followed only on an advertised https host", () => {
  const suffixes = ["payos.vn"];
  assert.equal(isTrustedCheckoutURL("https://pay.payos.vn/web/abc123", suffixes), true);
  assert.equal(isTrustedCheckoutURL("https://payos.vn/x", suffixes), true);
  assert.equal(isTrustedCheckoutURL("https://pay.payos.vn:443/x", suffixes), true);
  assert.equal(isTrustedCheckoutURL("http://pay.payos.vn/web/abc", suffixes), false, "plain http");
  assert.equal(isTrustedCheckoutURL("https://evilpayos.vn/x", suffixes), false, "no dot boundary");
  assert.equal(isTrustedCheckoutURL("https://pay.payos.vn.evil.test/x", suffixes), false);
  assert.equal(isTrustedCheckoutURL("https://u:p@pay.payos.vn/x", suffixes), false, "credentials");
  assert.equal(isTrustedCheckoutURL("https://pay.payos.vn:8443/x", suffixes), false, "port");
  assert.equal(isTrustedCheckoutURL("not a url", suffixes), false);
  assert.equal(isTrustedCheckoutURL("https://pay.payos.vn/x", []), false, "no suffixes");
  for (const bad of ["", "vn", "1.2.3", "bad_label.vn", "-a.vn"])
    assert.equal(isTrustedCheckoutURL("https://pay.payos.vn/x", [bad]), false, bad);
});

test("only enabled, available, labelled providers with a valid host are offered", () => {
  assert.deepEqual(availableCheckoutProviders(null), []);
  assert.deepEqual(availableCheckoutProviders(capabilities([provider("payos")], { checkout_enabled: false })), []);
  assert.deepEqual(availableCheckoutProviders(capabilities([provider("payos")], { providers: null })), []);
  const offered = availableCheckoutProviders(
    capabilities([
      provider("payos"),
      provider("momo", { enabled: false }),
      provider("vnpay", { checkout_available: false }),
      provider("zalo", { display_label: "  " }),
      provider("bank", { checkout_host_suffixes: ["localhost"] }),
      provider(" ", {}),
    ]),
  );
  assert.deepEqual(offered.map((p) => p.id), ["payos"]);
});

test("the default provider is the advertised default only when it is actually offered", () => {
  assert.equal(defaultCheckoutProvider(capabilities([provider("payos"), provider("momo")])), "payos");
  assert.equal(defaultCheckoutProvider(capabilities([provider("momo")])), "");
  assert.equal(
    defaultCheckoutProvider(capabilities([provider("payos", { enabled: false })])),
    "",
    "a disabled default is never selected",
  );
});

test("a returned checkout session must match its provider's advertised hosts", () => {
  const caps = capabilities([provider("payos"), provider("momo")]);
  assert.equal(isTrustedCheckoutSession({ provider: "payos", checkout_url: "https://pay.payos.vn/x" }, caps), true);
  assert.equal(isTrustedCheckoutSession({ provider: "payos", checkout_url: "https://pay.momo.vn/x" }, caps), false);
  assert.equal(isTrustedCheckoutSession({ provider: "unknown", checkout_url: "https://pay.payos.vn/x" }, caps), false);
  assert.equal(isTrustedCheckoutSession({ provider: "payos", checkout_url: "https://pay.payos.vn/x" }, null), false);
});
