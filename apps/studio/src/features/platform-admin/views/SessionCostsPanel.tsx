import type { AdminSessionCosts } from "../sessionCostContracts";
import { avatarUpperBoundNote, usdState, usdText } from "../sessionCostFormat";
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
      <h3 id="admin-session-costs-title">Chi phí theo phiên live</h3>
      <p>
        Chi phí ước tính từ đơn giá cấu hình, không phải số tiền đã trả cho nhà cung cấp. “Chưa có
        dữ liệu” nghĩa là chưa đo hoặc chưa có đơn giá, không phải 0 đồng. Chi phí LiveKit và lợi
        nhuận chưa được đo nên luôn là “Chưa có dữ liệu”.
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
          label="Chi phí đã biết (trang này)"
          value={summary.known_usd}
          availability={summary.known_usd === null ? "unknown" : "available"}
          format={usdText}
          helper="Chỉ cộng các loại đã có đơn giá nên chưa phải tổng chi phí; chỉ tính các phiên đang hiển thị."
        />
        <MetricCard
          label="Lợi nhuận ước tính"
          value={null}
          availability="unknown"
          helper="Chưa có giá gói làm cơ sở tính."
        />
      </div>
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
            label: "Tổng chi phí ước tính",
            render: (row) => (
              <span className="platform-admin__wrap-text">
                {usdState(row.total_usd, row.known_usd)}
              </span>
            ),
          },
          {
            key: "LLM",
            label: "Mô hình AI",
            render: (row) => (
              <span className="platform-admin__wrap-text">
                Vào: {qty(row.kinds.LLM.quantities.input_tokens, "token")}
                <br />
                Ra: {qty(row.kinds.LLM.quantities.output_tokens, "token")}
                <br />
                {usdState(row.kinds.LLM)}
              </span>
            ),
          },
          {
            key: "TTS",
            label: "Giọng nói",
            render: (row) => (
              <span className="platform-admin__wrap-text">
                {qty(row.kinds.TTS.quantities.characters, "ký tự")}
                <br />
                {usdState(row.kinds.TTS)}
              </span>
            ),
          },
          {
            key: "AVATAR",
            label: "Avatar",
            render: (row) => (
              <span className="platform-admin__wrap-text">
                {qty(row.kinds.AVATAR.quantities.seconds, "giây")}
                <br />
                {usdState(row.kinds.AVATAR)}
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
              <span className="platform-admin__wrap-text">{usdState(row.kinds.LIVEKIT)}</span>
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
