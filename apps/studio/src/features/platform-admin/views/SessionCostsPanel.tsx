import type { AdminSessionCosts } from "../sessionCostContracts";
import { avatarUpperBoundNote, costKindLabels, costParts, usdText } from "../sessionCostFormat";
import type { CostKind, CostKindValue, CostMeasured } from "../sessionCostContracts";
import type { AdminQueryState } from "../useAdminQuery";
import { DataTable } from "../components/DataTable";
import { MetricCard } from "../components/MetricCard";
import { OptionalDataCard, OptionalLoadingCard } from "../../../studio/StudioFaults";

const time = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
// Never render a missing quantity as 0: null is "no data".
const qty = (value: number | null, unit: string) =>
  value === null ? "Chưa có dữ liệu" : `${number.format(value)} ${unit}`;
// Each cost cell says which of three things it is: measured, estimated, or not counted.
function CostCell({
  measured,
  value,
  ratesVersion,
  knownUsd,
}: {
  measured: string;
  value: CostMeasured;
  ratesVersion: string | null;
  knownUsd?: number | null;
}) {
  const { estimate, missing } = costParts(value, ratesVersion, knownUsd);
  return (
    <span className="platform-admin__wrap-text">
      Đã đo: {measured}
      <br />
      Ước tính: {estimate ?? "chưa có"}
      {missing ? (
        <>
          <br />
          Chưa tính: {missing}
        </>
      ) : null}
    </span>
  );
}
const kindMeasured = (kind: CostKind, v: CostKindValue) =>
  kind === "LLM"
    ? `vào ${qty(v.quantities.input_tokens, "token")}, ra ${qty(v.quantities.output_tokens, "token")}`
    : kind === "TTS"
      ? qty(v.quantities.characters, "ký tự")
      : kind === "AVATAR"
        ? qty(v.quantities.seconds, "giây")
        : "chưa đo";
const shortId = (id: string) => `${id.slice(0, 8)}…`;

export function SessionCostsPanel({
  state,
  fromDay,
  toDay,
  rangeProblem,
  onDaysChange,
  onPageChange,
  onRetry,
}: {
  state: AdminQueryState<AdminSessionCosts>;
  fromDay: string;
  toDay: string;
  rangeProblem: "" | "missing" | "invalid";
  onDaysChange: (fromDay: string, toDay: string) => void;
  onPageChange: (offset: number) => void;
  onRetry: () => void;
}) {
  return (
    <section aria-labelledby="admin-session-costs-title">
      <h3 id="admin-session-costs-title">Chi phí phiên</h3>
      <p>
        <strong>Đã đo</strong>: số lượng thực tế. <strong>Ước tính</strong>: số đo nhân đơn giá cấu
        hình, không phải hóa đơn nhà cung cấp. <strong>Chưa tính</strong>: thiếu số đo hoặc đơn giá,
        không phải 0 đồng.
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
      {state.kind === "loading" || state.kind === "idle" ? (
        <OptionalLoadingCard label="chi phí theo phiên" />
      ) : state.kind !== "ready" ? (
        <OptionalDataCard label="chi phí theo phiên" onRetry={onRetry} />
      ) : (
        <Ready data={state.data} onPageChange={onPageChange} />
      )}
    </section>
  );
}

function Ready({
  data,
  onPageChange,
}: {
  data: AdminSessionCosts;
  onPageChange: (offset: number) => void;
}) {
  const { summary } = data;
  const avatarNote = data.sessions
    .map((row) => avatarUpperBoundNote(data.rates_version, row.kinds.AVATAR))
    .find(Boolean);
  const notCounted = (Object.keys(costKindLabels) as CostKind[]).filter((kind) =>
    data.sessions.some((row) => row.missing_kinds.includes(kind)),
  );
  return (
    <>
      <p>
        Từ {time(data.window.from)} đến {time(data.window.to)} (giờ Việt Nam).{" "}
        {data.rates_version
          ? `Bảng đơn giá: ${data.rates_version}.`
          : "Chưa cấu hình bảng đơn giá: chỉ hiển thị số đo (token, ký tự, giây), chưa quy ra tiền."}
      </p>
      {avatarNote ? <p>{avatarNote}</p> : null}
      <div className="platform-admin__metric-grid">
        <MetricCard
          label="Phiên trong khoảng thời gian"
          value={data.total}
          availability="available"
        />
        <MetricCard
          label="Chi phí đã tính được (trang này)"
          value={summary.known_usd}
          availability={summary.known_usd === null ? "unknown" : "available"}
          format={usdText}
          helper="Chỉ cộng phần đã có số đo và đơn giá; chưa phải tổng chi phí."
        />
      </div>
      {notCounted.length ? (
        <p>Chưa tính (trang này): {notCounted.map((kind) => costKindLabels[kind]).join(", ")}.</p>
      ) : null}
      <DataTable
        caption="Chi phí ước tính theo phiên live"
        label="Bảng chi phí theo phiên live"
        rows={data.sessions}
        rowKey={(row) => row.stream_session_id}
        columns={[
          {
            key: "session",
            label: "Phiên / cửa hàng",
            render: (row) => (
              <span className="platform-admin__wrap-text">
                {time(row.started_at)}
                <br />
                Cửa hàng {shortId(row.tenant_id)}
              </span>
            ),
          },
          {
            key: "live",
            label: "Thời lượng live",
            render: (row) =>
              row.live_seconds.availability === "available" && row.live_seconds.value !== null
                ? `${number.format(row.live_seconds.value / 60)} phút`
                : "Chưa có dữ liệu",
          },
          {
            key: "total",
            label: "Chi phí đã tính được",
            render: (row) => (
              <CostCell
                measured={
                  row.live_seconds.availability === "available" && row.live_seconds.value !== null
                    ? `${number.format(row.live_seconds.value / 60)} phút live`
                    : "chưa có thời lượng"
                }
                value={row.total_usd}
                ratesVersion={data.rates_version}
                knownUsd={row.known_usd}
              />
            ),
          },
          {
            key: "LLM",
            label: "Mô hình AI",
            render: (row) => (
              <CostCell
                measured={kindMeasured("LLM", row.kinds.LLM)}
                value={row.kinds.LLM}
                ratesVersion={data.rates_version}
              />
            ),
          },
          {
            key: "TTS",
            label: "Giọng nói",
            render: (row) => (
              <CostCell
                measured={kindMeasured("TTS", row.kinds.TTS)}
                value={row.kinds.TTS}
                ratesVersion={data.rates_version}
              />
            ),
          },
          {
            key: "AVATAR",
            label: "Avatar",
            render: (row) => (
              <span className="platform-admin__wrap-text">
                <CostCell
                  measured={kindMeasured("AVATAR", row.kinds.AVATAR)}
                  value={row.kinds.AVATAR}
                  ratesVersion={data.rates_version}
                />
                {avatarUpperBoundNote(data.rates_version, row.kinds.AVATAR) ? (
                  <>
                    <br />
                    <small>Cận trên theo giá vượt gói</small>
                  </>
                ) : null}
              </span>
            ),
          },
          {
            key: "LIVEKIT",
            label: "LiveKit",
            render: (row) => (
              <CostCell
                measured={kindMeasured("LIVEKIT", row.kinds.LIVEKIT)}
                value={row.kinds.LIVEKIT}
                ratesVersion={data.rates_version}
              />
            ),
          },
        ]}
      />
      {!data.sessions.length ? <p>Không có phiên live nào trong khoảng thời gian này.</p> : null}
      <nav className="platform-admin__pagination" aria-label="Phân trang chi phí theo phiên">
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
