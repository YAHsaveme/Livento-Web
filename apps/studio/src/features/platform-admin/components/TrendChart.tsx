import { useId } from "react";
import { buildTrendSegments, type TrendPoint } from "./metricFormatting";

export function TrendChart({ title, points, valueLabel = "Giá trị", format = (value: number) => String(value) }: {
  title: string;
  points: TrendPoint[];
  valueLabel?: string;
  format?: (value: number) => string;
}) {
  const id = useId().replace(/:/g, "");
  const segments = buildTrendSegments(points);
  const values = points.flatMap((point) => point.value === null ? [] : [point.value]);
  const max = Math.max(1, ...values);
  const x = (point: TrendPoint) => points.length <= 1 ? 50 : (points.indexOf(point) / (points.length - 1)) * 100;
  const y = (value: number) => 36 - (value / max) * 30;
  return (
    <figure className="platform-admin__chart">
      <figcaption id={`${id}-title`}>{title}</figcaption>
      <svg viewBox="0 0 100 40" role="img" aria-labelledby={`${id}-title`} focusable="false">
        {segments.map((segment, index) => {
          const original = segment.map((item) => points.find((point) => point.label === item.label && point.value === item.value) ?? item);
          if (original.length === 1)
            return (
              <circle
                key={index}
                cx={x(original[0])}
                cy={y(original[0].value!)}
                r="1.5"
                fill="var(--pa-brand-primary)"
              />
            );
          return (
            <polyline
              key={index}
              fill="none"
              stroke="var(--pa-brand-primary)"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
              points={original.map((point) => `${x(point)},${y(point.value!)}`).join(" ")}
            />
          );
        })}
      </svg>
      <details className="platform-admin__chart-data">
        <summary>Xem dữ liệu dạng bảng</summary>
        <table>
          <caption>{title}</caption>
          <thead><tr><th scope="col">Thời gian</th><th scope="col">{valueLabel}</th></tr></thead>
          <tbody>{points.map((point) => <tr key={point.label}><th scope="row">{point.label}</th><td>{point.value === null ? "Chưa có dữ liệu" : format(point.value)}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
