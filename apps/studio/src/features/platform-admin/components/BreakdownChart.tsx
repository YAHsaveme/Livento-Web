export function BreakdownChart({
  title,
  items,
  format = (value: number) => String(value),
}: {
  title: string;
  items: { label: string; value: number }[];
  format?: (value: number) => string;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <figure className="platform-admin__breakdown" aria-label={title}>
      <figcaption>{title}</figcaption>
      <ul>
        {items.map((item) => (
          <li key={item.label}>
            <span>{item.label}</span>
            <span className="platform-admin__breakdown-bar" aria-hidden="true">
              <span style={{ width: `${Math.max(0, Math.min(100, (item.value / max) * 100))}%` }} />
            </span>
            <strong>{format(item.value)}</strong>
          </li>
        ))}
      </ul>
    </figure>
  );
}
