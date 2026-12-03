import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

const apiStub =
  "data:text/javascript,export const api = { request() { throw new Error('Unexpected API request'); } };";
const exporterUrl = new URL("../src/customer/exportData.ts", import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL === exporterUrl.href && specifier === "../api")
      return nextResolve(apiStub, context);
    return nextResolve(specifier, context);
  },
});
const { api } = await import(apiStub);
const { csvCell, exportPaymentsCSV } = await import(exporterUrl.href);
hooks.deregister();

test("finance CSV neutralizes spreadsheet formulas and keeps quoted multiline names in one cell", () => {
  assert.equal(
    csvCell('=HYPERLINK("https://invalid.test")'),
    '"\'=HYPERLINK(""https://invalid.test"")"',
  );
  assert.equal(csvCell("  @SUM(1,2)"), '"\'  @SUM(1,2)"');
  assert.equal(csvCell('Gói "Đặc biệt",\nDòng hai'), '"Gói ""Đặc biệt"",\nDòng hai"');
  assert.equal(csvCell(49000), '"49000"');
  assert.equal(csvCell(null), '""');
});

test("payment CSV exports TEST orders across both pages using API plan names", async (t) => {
  const paid = {
    id: "TEST-paid",
    plan: 'Gói "Đặc biệt", tháng',
    amount_vnd: 49000,
    status: "paid",
    created_at: "2026-12-01T01:02:03Z",
    paid_at: "2026-12-01T01:03:04Z",
    credit_grant_ms: 90000,
  };
  const pending = {
    id: "TEST-pending",
    plan: "=SUM(1,2)",
    amount_vnd: 99000,
    status: "pending",
    created_at: "2026-12-02T02:03:04Z",
    paid_at: null,
    credit_grant_ms: 0,
  };
  const firstRequest = "/workspaces/TEST-tenant/billing/orders?limit=100&offset=0";
  const secondRequest = "/workspaces/TEST-tenant/billing/orders?limit=100&offset=100";
  const request = t.mock.method(api, "request", async (url: string) => {
    if (url === firstRequest) return { orders: [paid], has_more: true };
    assert.equal(url, secondRequest);
    return { orders: [pending], has_more: false };
  });
  const createObjectURL = t.mock.method(
    URL,
    "createObjectURL",
    (_blob: Blob) => "blob:TEST-payment-csv",
  );
  t.mock.method(URL, "revokeObjectURL", () => {});
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const link = { href: "", download: "", click: t.mock.fn(), remove: t.mock.fn() };
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      body: { append() {} },
      createElement(tag: string) {
        assert.equal(tag, "a");
        return link;
      },
    },
  });
  t.after(() => Reflect.deleteProperty(globalThis, "document"));

  await exportPaymentsCSV("TEST-tenant");
  t.mock.timers.tick(1000);

  assert.deepEqual(
    request.mock.calls.map(({ arguments: [url] }) => url),
    [firstRequest, secondRequest],
  );
  assert.equal(link.download, "livento-payments.csv");
  assert.equal(link.click.mock.callCount(), 1);
  assert.equal(createObjectURL.mock.callCount(), 1);
  const [blob] = createObjectURL.mock.calls[0].arguments;
  assert.equal(blob.type, "text/csv;charset=utf-8");
  assert.deepEqual(
    Buffer.from(await blob.arrayBuffer()),
    Buffer.from(
      "\uFEFF" +
        [
          '"Mã giao dịch","Gói","Số tiền VND","Trạng thái","Tạo lúc","Thanh toán lúc","Phút live theo đơn"',
          '"TEST-paid","Gói ""Đặc biệt"", tháng","49000","paid","2026-12-01T01:02:03Z","2026-12-01T01:03:04Z","1,5"',
          '"TEST-pending","\'=SUM(1,2)","99000","pending","2026-12-02T02:03:04Z","","0"',
        ].join("\r\n"),
      "utf8",
    ),
  );
});
