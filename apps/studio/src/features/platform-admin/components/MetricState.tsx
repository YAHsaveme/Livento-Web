import { metricStateLabel, type AdminUIAvailability } from "./metricFormatting";

export function MetricState({
  availability,
  reason,
}: {
  availability: AdminUIAvailability;
  reason?: string | null;
}) {
  if (availability === "available") return null;
  return (
    <span
      className={`platform-admin__metric-state platform-admin__metric-state--${availability}`}
      role="status"
    >
      <span aria-hidden="true">{availability === "unavailable" ? "!" : "•"}</span>
      <span>{metricStateLabel(availability)}</span>
      {reason ? <span className="platform-admin__sr-only">. {reason}</span> : null}
    </span>
  );
}
