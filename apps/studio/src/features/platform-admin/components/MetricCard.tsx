import type { ReactNode } from "react";
import { formatAdminMetric, type AdminUIAvailability } from "./metricFormatting";
import { sparklineGeometry } from "./sparkline";

export function MetricCard({
  label,
  value,
  availability,
  unit,
  helper,
  format,
  trend,
  icon,
}: {
  label: string;
  value: number | null;
  availability: AdminUIAvailability;
  unit?: string;
  helper?: string;
  format?: (value: number) => string;
  trend?: (number | null)[];
  /** Decorative lucide icon shown in the card head; the label already names the metric. */
  icon?: ReactNode;
}) {
  const shown =
    availability === "available" && value !== null && format
      ? format(value)
      : formatAdminMetric(availability, value);
  const sparkline = sparklineGeometry(availability === "available" ? (trend ?? []) : []);
  return (
    <article className="platform-admin__metric-card" data-availability={availability}>
      <div className="platform-admin__metric-card-head">
        <h3>{label}</h3>
        {icon ? (
          <span className="platform-admin__metric-card-icon" aria-hidden="true">
            {icon}
          </span>
        ) : null}
      </div>
      <p
        className="platform-admin__metric-card-value"
        data-kind={availability === "available" && value !== null ? "number" : "state"}
      >
        {shown}
        {availability === "available" && unit ? <span> {unit}</span> : null}
      </p>
      {sparkline.measured >= 2 ? (
        <svg
          className="platform-admin__metric-card-spark"
          viewBox="0 0 100 28"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          {sparkline.segments.map((points, index) => (
            <polyline
              key={index}
              points={points.map((point) => `${point.x},${point.y}`).join(" ")}
            />
          ))}
          {sparkline.dots.map((point) => (
            <line
              key={point.x}
              className="platform-admin__metric-card-spark-dot"
              x1={point.x}
              x2={point.x}
              y1={point.y}
              y2={point.y}
            />
          ))}
        </svg>
      ) : null}
      {helper ? <p className="platform-admin__metric-card-helper">{helper}</p> : null}
    </article>
  );
}
