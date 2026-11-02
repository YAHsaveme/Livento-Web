import assert from "node:assert/strict";
import { test } from "node:test";
import * as checkout from "../src/customer/checkoutProvider.ts";

test("server suffixes authorize only HTTPS DNS hosts at a label boundary", () => {
  for (const url of ["https://gateway.example/x", "https://pay.gateway.example/x", "https://gateway.example:443/x"]) {
    assert.equal(checkout.isTrustedCheckoutURL(url, [" .GATEWAY.example "]), true, url);
  }
  for (const url of ["http://gateway.example/x", "https://evilgateway.example", "https://gateway.example.evil.test", "https://user@gateway.example", "https://user:pass@gateway.example", "https://gateway.example:444", "https://127.0.0.1", "not a url"]) {
    assert.equal(checkout.isTrustedCheckoutURL(url, ["gateway.example"]), false, url);
  }
  for (const suffix of ["", " ", "https://gateway.example", "gateway.example/x", "*.example", "user@gateway.example", "gateway.example:443", "gate way.example", "..gateway.example", "-bad.example", "gateway..example", "127.0.0.1", "[::1]"]) {
    assert.equal(checkout.isTrustedCheckoutURL("https://gateway.example", [suffix]), false, suffix);
  }
  assert.equal(checkout.isTrustedCheckoutURL("https://gateway.example", []), false);
});

const provider = { id: "fixture-gateway", display_label: "Cổng kiểm thử", enabled: true, checkout_available: true, checkout_host_suffixes: ["gateway.example"] };
const capabilities = { version: 1, observed_at: "2026-10-30T00:00:00Z", checkout_enabled: true, default_provider: provider.id, providers: [provider] };
test("capability policy honors only a valid default and never selects the first provider", () => {
  assert.equal(checkout.defaultCheckoutProvider(capabilities), provider.id);
  assert.equal(checkout.defaultCheckoutProvider({ ...capabilities, default_provider: null }), "");
  assert.equal(checkout.defaultCheckoutProvider({ ...capabilities, default_provider: "missing" }), "");
  for (const patch of [{ enabled: false }, { checkout_available: false }, { display_label: " " }, { id: " " }, { checkout_host_suffixes: ["*.example"] }]) {
    assert.deepEqual(checkout.availableCheckoutProviders({ ...capabilities, providers: [{ ...provider, ...patch }] }), []);
  }
  assert.deepEqual(checkout.availableCheckoutProviders({ ...capabilities, checkout_enabled: false }), []);
});

test("session trust follows its own available capability", () => {
  const session = { provider: provider.id, checkout_url: "https://pay.gateway.example/x" };
  assert.equal(checkout.isTrustedCheckoutSession(session, capabilities), true);
  assert.equal(checkout.isTrustedCheckoutSession({ ...session, provider: "missing" }, capabilities), false);
  assert.equal(checkout.isTrustedCheckoutSession({ ...session, checkout_url: "https://evil.example" }, capabilities), false);
  assert.equal(checkout.isTrustedCheckoutSession(session, { ...capabilities, checkout_enabled: false }), false);
});
