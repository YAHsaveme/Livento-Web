import type { AdminTenantCosts, PlanCost, TenantCost } from "../tenantCostContracts";
import { costParts, usdText } from "../sessionCostFormat";
import {
  avatarMarginText,
  avatarUsdText,
  avatarVndText,
  fxBanner,
  marginNote,
  minutesText,
  revenueText,
} from "../tenantCostFormat";
import type { AdminQueryState } from "../useAdminQuery";
import { DataTable, type DataColumn } from "../components/DataTable";
import { MetricCard } from "../components/MetricCard";
import { OptionalDataCard, OptionalLoadingCard } from "../../../studio/StudioFaults";

const time = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const shortId = (id: string) => `${id.slice(0, 8)}…`;
const planName = (code: string | null) => (code === null || code === "none" ? "Chưa có gói" : code);

type Row = PlanCost | TenantCost;
/** Avatar columns exist only when the API sends them (before API #168 there is nothing extra to show). */
function avatarColumns<T extends Row>(): DataColumn<T>[] {
  return [
    {
      key: "avatar-minutes",
      label: "Phút avatar",
      render: (row) => minutesText(row.avatar!.minutes),
    },
    {
      key: "avatar-cost",
      label: "Chi phí avatar",
      render: (row) => (
        <span className="platform-admin__wrap-text">
          USD: {avatarUsdText(row.avatar!)}
          <br />
          VND: {avatarVndText(row.avatar!)}
        </span>
      ),
    },
    { key: "avatar-revenue", label: "Doanh thu (VND)", render: (row) => revenueText(row.avatar!) },
    {
      key: "avatar-margin",
      label: "Biên lợi nhuận (%)",
      render: (row) => avatarMarginText(row.avatar!),
    },
  ];
}
function totalCell(row: Row, ratesVersion: string | null) {
  const { estimate, missing } = costParts(row.total_usd, ratesVersion, row.known_usd);
  return (
    <span className="platform-admin__wrap-text">
      {estimate ?? "Không rõ"}
      {missing ? (
        <>
          <br />
          <small>Chưa tính: {missing}</small>
        </>
      ) : null}
    </span>
  );
}

export function TenantCostsPanel({
  state,
  stale,
  fromDay,
  toDay,
  rangeProblem,
  onDaysChange,
  onPageChange,
  onRetry,
}: {
  state: AdminQueryState<AdminTenantCosts>;
  /** Last loaded data, kept on screen while a newer request runs. */
  stale: AdminTenantCosts | null;
  fromDay: string;
  toDay: string;
  rangeProblem: "" | "missing" | "invalid";
  onDaysChange: (fromDay: string, toDay: string) => void;
  onPageChange: (offset: number) => void;
  onRetry: () => void;
}) {
  const refreshing = state.kind === "loading" || state.kind === "idle";
  return (
    <section aria-labelledby="admin-cost-tenants-title">
      <h2 id="admin-cost-tenants-title">Chi phí theo gói & khách</h2>
      <p>
        Chi phí avatar là ước tính từ số phút đo được nhân đơn giá cấu hình, không phải hóa đơn nhà
        cung cấp. Giá trị chưa có đủ dữ liệu hiển thị là &quot;Không rõ&quot;, không phải 0.
      </p>
      <div className="platform-admin__filters">
        <label>
          Từ ngày
          <input
            type="date"
            value={fromDay}
            onChange={(event) => onDaysChange(event.target.value, toDay)}
          />
        </label>
        <label>
          Đến ngày
          <input
            type="date"
            value={toDay}
            onChange={(event) => onDaysChange(fromDay, event.target.value)}
          />
        </label>
        {fromDay || toDay ? (
          <button
            type="button"
            className="platform-admin__ghost"
            onClick={() => onDaysChange("", "")}
          >
            Dùng khoảng thời gian chung
          </button>
        ) : null}
      </div>
      {rangeProblem ? (
        <p role="alert">
          {rangeProblem === "missing"
            ? "Cần nhập cả hai ngày (từ ngày và đến ngày). Đang dùng khoảng thời gian chung ở phía trên."
            : "Khoảng ngày chưa hợp lệ (ngày phải có thật, tối đa 31 ngày). Đang dùng khoảng thời gian chung ở phía trên."}
        </p>
      ) : null}
      {state.kind === "ready" ? (
        <Ready data={state.data} onPageChange={onPageChange} />
      ) : refreshing && stale ? (
        <>
          <p role="status">Đang cập nhật…</p>
          <Ready data={stale} onPageChange={onPageChange} />
        </>
      ) : refreshing ? (
        <OptionalLoadingCard label="chi phí theo gói và khách" />
      ) : (
        <OptionalDataCard label="chi phí theo gói và khách" onRetry={onRetry} />
      )}
    </section>
  );
}

function Ready({
  data,
  onPageChange,
}: {
  data: AdminTenantCosts;
  onPageChange: (offset: number) => void;
}) {
  const hasAvatar = data.fx !== undefined;
  const planColumns: DataColumn<PlanCost>[] = [
    { key: "plan", label: "Gói", render: (row) => planName(row.plan_code) },
    { key: "tenants", label: "Số khách", render: (row) => row.tenants },
    { key: "sessions", label: "Số phiên", render: (row) => row.sessions },
    {
      key: "total",
      label: "Tổng chi phí đã tính được",
      render: (row) => totalCell(row, data.rates_version),
    },
    ...(hasAvatar ? avatarColumns<PlanCost>() : []),
  ];
  const tenantColumns: DataColumn<TenantCost>[] = [
    {
      key: "tenant",
      label: "Khách",
      render: (row) => (
        <span className="platform-admin__wrap-text">
          Cửa hàng {shortId(row.tenant_id)}
          <br />
          <small>{planName(row.plan_code)}</small>
        </span>
      ),
    },
    { key: "sessions", label: "Số phiên", render: (row) => row.sessions },
    {
      key: "total",
      label: "Tổng chi phí đã tính được",
      render: (row) => totalCell(row, data.rates_version),
    },
    ...(hasAvatar ? avatarColumns<TenantCost>() : []),
  ];
  return (
    <>
      <p>
        Từ {time(data.window.from)} đến {time(data.window.to)} (giờ Việt Nam).{" "}
        {data.rates_version
          ? `Bảng đơn giá: ${data.rates_version}.`
          : "Chưa cấu hình bảng đơn giá: chưa quy ra tiền."}
      </p>
      {data.fx?.status === "not_configured" ? <p role="alert">{fxBanner}</p> : null}
      {data.truncated ? (
        <p role="status">
          Có quá nhiều khách trong kỳ: số liệu theo gói và tổng chỉ gồm 5000 khách đầu tiên.
        </p>
      ) : null}
      {hasAvatar ? <p>{marginNote}</p> : null}
      <div className="platform-admin__metric-grid">
        <MetricCard label="Khách có phiên live" value={data.total} availability="available" />
        <MetricCard
          label="Chi phí đã tính được (toàn kỳ)"
          value={data.summary.known_usd}
          availability={data.summary.known_usd === null ? "unknown" : "available"}
          format={usdText}
          helper="Chỉ cộng phần đã có số đo và đơn giá; chưa phải tổng chi phí."
        />
      </div>
      <DataTable
        caption="Chi phí theo gói (toàn bộ khách trong kỳ)"
        label="Bảng chi phí theo gói"
        rows={data.by_plan}
        rowKey={(row) => row.plan_code}
        columns={planColumns}
      />
      {!data.by_plan.length ? <p>Không có phiên live nào trong khoảng thời gian này.</p> : null}
      <DataTable
        caption="Chi phí theo khách (chi phí đã tính được lớn nhất trước)"
        label="Bảng chi phí theo khách"
        rows={data.tenants}
        rowKey={(row) => row.tenant_id}
        columns={tenantColumns}
      />
      <nav className="platform-admin__pagination" aria-label="Phân trang chi phí theo khách">
        <button
          type="button"
          disabled={data.offset === 0}
          onClick={() => onPageChange(Math.max(0, data.offset - data.limit))}
        >
          Trang trước
        </button>
        <span>Trang {Math.floor(data.offset / data.limit) + 1}</span>
        <button
          type="button"
          disabled={data.next_offset === null}
          onClick={() => data.next_offset !== null && onPageChange(data.next_offset)}
        >
          Trang sau
        </button>
      </nav>
    </>
  );
}
