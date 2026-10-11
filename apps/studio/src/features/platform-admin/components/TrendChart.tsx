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
  const gradientId = `${id}-ocean-gradient`;
  const areaId = `${id}-ocean-area`;
  const glowId = `${id}-ocean-glow`;
  const segments = buildIndexedTrendSegments(points);
  const values = points.flatMap((point) => (point.value === null ? [] : [point.value]));
  const max = Math.max(1, ...values);
  const x = (index: number) => (points.length <= 1 ? 50 : (index / (points.length - 1)) * 100);
  const y = (value: number) => 36 - (value / max) * 30;
  return (
    <figure className="platform-admin__chart tw:relative tw:overflow-hidden">
      <figcaption id={`${id}-title`}>{title}</figcaption>
      <svg viewBox="0 0 100 40" role="img" aria-labelledby={`${id}-title`} focusable="false">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="var(--pa-brand-primary)" />
            <stop offset="0.58" stopColor="var(--pa-brand-accent)" />
            <stop offset="1" stopColor="var(--pa-brand-bright)" />
          </linearGradient>
          <linearGradient id={areaId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--pa-brand-accent)" stopOpacity="0.34" />
            <stop offset="1" stopColor="var(--pa-brand-primary)" stopOpacity="0.02" />
          </linearGradient>
          <filter id={glowId} x="-20%" y="-40%" width="140%" height="180%">
            <feGaussianBlur stdDeviation="0.9" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {[10, 20, 30].map((line) => (
          <line
            key={line}
            x1="0"
            x2="100"
            y1={line}
            y2={line}
            className="platform-admin__chart-gridline"
          />
        ))}
        {segments.map((segment, index) => {
          if (segment.length === 1)
            return (
              <circle
                key={index}
                cx={x(segment[0].index)}
                cy={y(segment[0].value)}
                r="1.6"
                className="platform-admin__chart-point"
              />
            );
          const linePoints = segment
            .map((point) => `${x(point.index)},${y(point.value)}`)
            .join(" ");
          const last = segment[segment.length - 1];
          const areaPoints = `${x(segment[0].index)},36 ${linePoints} ${x(last.index)},36`;
          return (
            <g key={index}>
              <polygon
                points={areaPoints}
                fill={`url(#${areaId})`}
                className="platform-admin__chart-area"
              />
              <polyline
                fill="none"
                stroke="var(--pa-brand-primary)"
                strokeWidth="3.1"
                vectorEffect="non-scaling-stroke"
                points={linePoints}
                opacity="0.16"
                className="platform-admin__chart-line-base"
              />
              <polyline
                fill="none"
                stroke={`url(#${gradientId})`}
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
                points={linePoints}
                filter={`url(#${glowId})`}
                className="platform-admin__chart-line"
              />
            </g>
          );
        })}
        {points.map((point, index) =>
          point.value === null ? null : (
            <circle
              key={`point-${index}`}
              cx={x(index)}
              cy={y(point.value)}
              r="0.9"
              className="platform-admin__chart-point"
            >
              <title>
                {point.label}: {format(point.value)}
              </title>
            </circle>
          ),
        )}
      </svg>
      <details className="platform-admin__chart-data">
        <summary>Xem dữ liệu dạng bảng</summary>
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
      </details>
    </figure>
  );
}
