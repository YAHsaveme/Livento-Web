import { sparklineGeometry, type SparklinePoint } from "./sparkline";
import { formatAdminMetric, type AdminUIAvailability } from "./metricFormatting";

const pointList = (points: readonly SparklinePoint[]) =>
  points.map((point) => `${point.x},${point.y}`).join(" ");

function Sparkline({ values }: { values: readonly (number | null)[] }) {
  const { segments, dots } = sparklineGeometry(values);
  if (!segments.length && !dots.length) return null;
  return (
    <svg
      className="platform-admin__metric-card-spark"
      viewBox="0 0 100 28"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {segments.map((points) => (
        <polyline key={`s${points[0].x}`} points={pointList(points)} />
      ))}
      {dots.map((point) => (
        <polyline
          key={`d${point.x}`}
          className="platform-admin__metric-card-spark-dot"
          points={pointList([point, point])}
        />
      ))}
    </svg>
  );
}

export function MetricCard({
  label,
  value,
  availability,
  unit,
  helper,
  format,
  trend,
}: {
  label: string;
  value: number | null;
  availability: AdminUIAvailability;
  unit?: string;
  helper?: string;
  format?: (value: number) => string;
  trend?: (number | null)[];
}) {
  const shown =
    availability === "available" && value !== null && format
      ? format(value)
      : formatAdminMetric(availability, value);
  return (
    <article
      className="platform-admin__metric-card tw:relative tw:min-w-0 tw:overflow-hidden"
      data-availability={availability}
    >
      <div className="platform-admin__metric-card-head">
        <h3>{label}</h3>
      </div>
      <p className="platform-admin__metric-card-value">
        <span className="platform-admin__metric-number">{shown}</span>
        {availability === "available" && unit ? <span> {unit}</span> : null}
      </p>
      {availability === "available" && trend ? <Sparkline values={trend} /> : null}
      {helper ? <p className="platform-admin__metric-card-helper">{helper}</p> : null}
    </article>
  );
}
