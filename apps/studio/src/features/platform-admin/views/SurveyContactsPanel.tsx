import type { SurveyContactsV2 } from "../contracts";
import { DataTable } from "../components/DataTable";

export function SurveyContactsPanel({ data, onPageChange }: {
  data: SurveyContactsV2;
  onPageChange?: (offset: number) => void;
}) {
  return <section aria-labelledby="admin-survey-contacts-title" style={{ overflowWrap: "anywhere", minWidth: 0 }}>
    <h2 id="admin-survey-contacts-title">Khách hàng đủ điều kiện liên hệ khảo sát</h2>
    <p>Đây là danh sách liên hệ đủ điều kiện theo sự đồng ý của khách hàng để tham khảo.</p>
    <p>Kênh liên hệ: {data.channel === "email" ? "Email" : "Điện thoại"}.</p>
    {data.cohort === "active_studio" ? <p>Đã đánh giá {data.evaluated_candidates} khách hàng để xác định khách hàng sử dụng Studio.
      {data.has_more_candidates ? " Còn khách hàng chưa được đánh giá; danh sách chưa bao phủ toàn bộ." : " Đã đánh giá hết khách hàng trong phạm vi được chọn."}
    </p> : null}
    {data.availability !== "available" ? <p>Chưa có dữ liệu</p> : <>
      <DataTable caption="Danh sách liên hệ đủ điều kiện" label="Bảng khách hàng đủ điều kiện liên hệ khảo sát" rows={data.items} rowKey={row => row.user_id} columns={[
        { key: "name", label: "Khách hàng", render: row => <span className="platform-admin__wrap-text">{row.name ?? "Chưa có tên"}</span> },
        data.channel === "email"
          ? { key: "email", label: "Email", render: row => <span className="platform-admin__wrap-text">{row.email ?? "Chưa có email"}</span> }
          : { key: "phone", label: "Số điện thoại", render: row => <span className="platform-admin__wrap-text">{row.phone ?? "Chưa có số điện thoại"}</span> },
      ]} />
      {!data.items.length ? <p>Không có khách hàng đủ điều kiện trong danh sách này.</p> : null}
      {onPageChange ? (
        <nav className="platform-admin__pagination" aria-label="Phân trang khách hàng đủ điều kiện khảo sát">
          <button type="button" disabled={data.offset === 0} onClick={() => onPageChange(Math.max(0, data.offset - data.limit))}>Trang trước</button>
          <span>Trang {Math.floor(data.offset / data.limit) + 1}</span>
          <button type="button" disabled={!data.has_more_candidates || data.offset + data.limit > 10000} onClick={() => onPageChange(data.offset + data.limit)}>Trang sau</button>
        </nav>
      ) : null}
    </>}
  </section>;
}
