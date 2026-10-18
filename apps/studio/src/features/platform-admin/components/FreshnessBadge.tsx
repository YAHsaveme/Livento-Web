export function FreshnessBadge({ stale, generatedAt }: { stale: boolean; generatedAt?: string }) {
  const label = stale ? "Dữ liệu đã cũ" : "Mới cập nhật";
  return (
    <span
      className={`platform-admin__freshness platform-admin__freshness--${stale ? "stale" : "fresh"}`}
      aria-label={generatedAt ? `${label}, ${generatedAt}` : label}
    >
      <span aria-hidden="true">{stale ? "!" : "✓"}</span>
      {label}
    </span>
  );
}
