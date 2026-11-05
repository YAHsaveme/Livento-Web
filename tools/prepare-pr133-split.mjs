import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { format, resolveConfig } from "prettier";

// Read-only Git operations. All snapshots and patches stay inside this worktree.
const base = "de1b7d1";
const root = process.cwd();
const output = path.join(root, "output/reviews/pr133-split");
fs.mkdirSync(output, { recursive: true });
for (const name of ["base", "ui", "payment"]) {
  const target = path.resolve(output, name);
  if (path.dirname(target) !== output || !target.startsWith(root + path.sep))
    throw Error("Unsafe snapshot target");
  fs.rmSync(target, { recursive: true, force: true });
}
const git = (...args) => execFileSync("git", args, { maxBuffer: 128 * 1024 * 1024 });
const paths = [
  ...new Set([
    ...git("diff", "--name-only", base).toString().trim().split("\n"),
    ...git("ls-files", "--others", "--exclude-standard")
      .toString()
      .trim()
      .split("\n")
      .filter((file) => /^(apps|packages|tools|docs\/reviews)\//.test(file)),
  ]),
]
  .filter(Boolean)
  .sort();
const batch = execFileSync("git", ["cat-file", "--batch"], {
  input: paths.map((file) => `${base}:${file}\n`).join(""),
  maxBuffer: 128 * 1024 * 1024,
});
const baseFiles = new Map();
let offset = 0;
for (const file of paths) {
  const end = batch.indexOf(10, offset);
  const header = batch.subarray(offset, end).toString();
  offset = end + 1;
  if (header.endsWith(" missing")) baseFiles.set(file, null);
  else {
    const size = Number(header.split(" ").at(-1));
    baseFiles.set(file, batch.subarray(offset, offset + size));
    offset += size + 1;
  }
}
const fromBase = (file) => baseFiles.get(file) ?? null;
const paymentFiles = [
  "apps/studio/src/customer/api.ts",
  "apps/studio/src/customer/types.ts",
  "apps/studio/src/customer/checkoutProvider.ts",
  "apps/studio/src/site/billing/CheckoutPage.tsx",
  "apps/studio/tests/customerCheckout.test.ts",
  "apps/studio/tests/checkoutProvider.test.ts",
  "apps/studio/tests/frontendMigrationContract.test.ts",
  "apps/studio/src/site/styles/site-pages.scss",
];
const overrides = new Map();
for (const file of paymentFiles.slice(0, 2)) overrides.set(file, fromBase(file).toString());
overrides.set(paymentFiles[4], fromBase(paymentFiles[4]).toString());
let provider = fromBase(paymentFiles[2]).toString();
provider = provider.replace(
  'parsed.protocol === "https:" &&',
  'parsed.protocol === "https:" && !parsed.username && !parsed.password && (!parsed.port || parsed.port === "443") &&',
);
overrides.set(paymentFiles[2], provider);
let checkout = fromBase(paymentFiles[3]).toString();
checkout = checkout.replace(
  "creditConversionText, formatCredit, formatCreditAmount",
  "creditConversionText, formatCredit, formatCreditAmount, trialPolicyText",
);
checkout = checkout.replace("  packValidityText,", "  packValidityText,\n  billingPeriodText,");
const periodStart = checkout.indexOf("function periodLabel(");
const componentStart = checkout.indexOf("export function CheckoutPage", periodStart);
if (periodStart < 0 || componentStart < 0) throw Error("Legacy checkout shape changed");
checkout = checkout.slice(0, periodStart) + checkout.slice(componentStart);
checkout = checkout.replace(
  "if (!isTrustedCheckoutURL(session.checkout_url, CHECKOUT_PROVIDER))",
  "if (session.provider !== CHECKOUT_PROVIDER || !isTrustedCheckoutURL(session.checkout_url, CHECKOUT_PROVIDER))",
);
checkout = checkout.replace(
  '{plan.product_kind !== "topup" && <small>{periodLabel(plan)}</small>}',
  "<small>{billingPeriodText(plan)}</small>\n<p>Mỗi gói có hạn riêng, không cộng dồn, không hoàn tiền.</p>\n<p>{trialPolicyText}</p>",
);
if (checkout.includes("getPaymentCapabilities")) throw Error("UI checkout depends on capabilities");
overrides.set(paymentFiles[3], checkout);
overrides.set(
  paymentFiles[5],
  `import assert from "node:assert/strict";
import { test } from "node:test";
import { CHECKOUT_PROVIDER, isTrustedCheckoutURL } from "../src/customer/checkoutProvider.ts";
test("UI-only checkout preserves PayOS with trusted HTTPS hosts", () => {
  assert.equal(CHECKOUT_PROVIDER, "payos");
  assert.equal(isTrustedCheckoutURL("https://pay.payos.vn/order", CHECKOUT_PROVIDER), true);
  for (const url of ["http://pay.payos.vn", "https://evilpayos.vn", "https://payos.vn.evil.com", "https://user@payos.vn", "https://payos.vn:444"]) assert.equal(isTrustedCheckoutURL(url, CHECKOUT_PROVIDER), false);
});
`,
);
let migration = fs.readFileSync(paymentFiles[6], "utf8");
const paymentStart = migration.indexOf('it("checkout binds capability');
const uiResume = migration.indexOf('describe("Studio to current Homepage routing"', paymentStart);
if (paymentStart < 0 || uiResume < 0) throw Error("Payment test boundary changed");
migration = migration.slice(0, paymentStart) + migration.slice(uiResume);
overrides.set(paymentFiles[6], migration);
let css = fs.readFileSync(paymentFiles[7], "utf8");
css = css.replace(
  /\.billing-action \.billing-provider-options label\s*\{[^}]*\}\s*\.billing-action \.billing-provider-options input\s*\{[^}]*\}\s*/,
  "",
);
overrides.set(paymentFiles[7], css);
for (const [file, text] of overrides)
  overrides.set(file, await format(text, { ...(await resolveConfig(file)), filepath: file }));

const records = [];
function writeSnapshot(name, file, bytes) {
  if (bytes === null) return;
  const target = path.join(output, name, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bytes);
}
for (const file of paths) {
  const before = fromBase(file);
  const after = fs.existsSync(file) ? fs.readFileSync(file) : null;
  const ui = overrides.has(file) ? Buffer.from(overrides.get(file)) : after;
  writeSnapshot("base", file, before);
  writeSnapshot("ui", file, ui);
  writeSnapshot("payment", file, after);
  const differs = (a, b) => (a === null || b === null ? a !== b : !a.equals(b));
  records.push({ path: file, uiA: differs(before, ui), paymentB: differs(ui, after) });
}
function patch(before, after, file) {
  const result = spawnSync(
    "git",
    ["diff", "--no-index", "--binary", "--no-renames", before, after],
    { cwd: output, maxBuffer: 128 * 1024 * 1024 },
  );
  if (result.status !== 0 && result.status !== 1) throw Error(result.stderr.toString());
  const bytes = result.stdout.toString().replace(/([ab])\/(?:base|ui|payment)\//g, "$1/");
  fs.writeFileSync(path.join(output, file), bytes);
  return {
    file: `output/reviews/pr133-split/${file}`,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}
const manifest = {
  base: git("rev-parse", base).toString().trim(),
  startingHead: git("rev-parse", "HEAD").toString().trim(),
  patches: [patch("base", "ui", "ui-a.patch"), patch("ui", "payment", "payment-b.patch")],
  paths: records,
};
fs.writeFileSync(path.join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(
  JSON.stringify(
    {
      ...manifest,
      paths: {
        uiA: records.filter((r) => r.uiA).length,
        paymentB: records.filter((r) => r.paymentB).length,
      },
    },
    null,
    2,
  ),
);
