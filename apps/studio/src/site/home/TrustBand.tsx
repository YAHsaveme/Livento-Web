const capabilities = [
  { value: "Facebook Live", label: "Kết nối và kiểm tra trước khi phát" },
  { value: "Kiểm duyệt", label: "Kiểm tra nội dung trước khi phản hồi" },
  { value: "Ngân sách", label: "Cảnh báo và chủ động điều chỉnh chi phí" },
  { value: "Báo cáo", label: "Người xem, tương tác và chi phí rõ ràng" },
];

export function TrustBand() {
  return (
    <section className="trust-band" aria-label="Năng lực vận hành LIVENTO">
      <div className="site-container trust-grid">
        {capabilities.map((capability) => (
          <div key={capability.label}>
            <strong>{capability.value}</strong>
            <span>{capability.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
