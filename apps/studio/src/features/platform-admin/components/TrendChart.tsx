import { useId } from "react";
import { buildIndexedTrendSegments, type TrendPoint } from "./metricFormatting";

export function TrendChart({
  title,
  points,
  valueLabel = "Giá trị",
  format = (value: number) => String(value),
}: {
  title: string;
  points: TrendPoint[];
  valueLabel?: string;
  format?: (value: number) => string;
}) {
  const id = useId().replace(/:/g, "");
  const segments = buildIndexedTrendSegments(points);
  const values = points.flatMap((point) => (point.value === null ? [] : [point.value]));
  const max = Math.max(1, ...values);
  const x = (index: number) => (points.length <= 1 ? 50 : (index / (points.length - 1)) * 100);
  const y = (value: number) => 36 - (value / max) * 30;
  return (
    <figure className="platform-admin__chart">
      <figcaption id={`${id}-title`}>{title}</figcaption>
      <svg
        viewBox="0 0 100 40"
        preserveAspectRatio="none"
        role="img"
        aria-labelledby={`${id}-title`}
        focusable="false"
      >
        {segments.map((segment, index) => {
          if (segment.length === 1)
            return (
              <circle
                key={index}
                cx={x(segment[0].index)}
                cy={y(segment[0].value)}
                r="1.5"
                fill="var(--pa-brand-primary)"
              />
            );
          const line = segment.map((point) => `${x(point.index)},${y(point.value)}`);
          return (
            <g key={index}>
              <polygon
                className="platform-admin__chart-area"
                points={`${x(segment[0].index)},36 ${line.join(" ")} ${x(segment[segment.length - 1].index)},36`}
              />
              <polyline
                fill="none"
                stroke="var(--pa-brand-primary)"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
                points={line.join(" ")}
              />
            </g>
          );
        })}
      </svg>
      <details className="platform-admin__chart-data">
        <summary>Xem dữ liệu dạng bảng</summary>
        <div
          className="platform-admin__chart-scroll"
          role="region"
          aria-label={`Dữ liệu: ${title}`}
          tabIndex={0}
        >
          <table>
            <caption>{title}</caption>
            <thead>
              <tr>
                <th scope="col">Thời gian</th>
                <th scope="col">{valueLabel}</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point, index) => (
                <tr key={`${point.label}-${index}`}>
                  <th scope="row">{point.label}</th>
                  <td>{point.value === null ? "Chưa có dữ liệu" : format(point.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
