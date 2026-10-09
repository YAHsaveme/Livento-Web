import { MetricState } from "./MetricState";
import { formatAdminMetric, metricStateLabel, type AdminUIAvailability } from "./metricFormatting";

export function MetricCard({ label, value, availability, unit, helper, reason, format }: {
  label: string;
  value: number | null;
  availability: AdminUIAvailability;
  unit?: string;
  helper?: string;
  reason?: string | null;
  format?: (value: number) => string;
}) {
  const shown = availability === "available" && value !== null && format ? format(value) : formatAdminMetric(availability, value);
  return (
    <article className="platform-admin__metric-card" data-availability={availability} aria-label={`${label}: ${shown}`}>
      <div className="platform-admin__metric-card-head">
        <h3>{label}</h3>
        <span className="platform-admin__metric-card-state">{metricStateLabel(availability)}</span>
      </div>
      <p className="platform-admin__metric-card-value">{shown}{availability === "available" && unit ? <span> {unit}</span> : null}</p>
      <MetricState availability={availability} reason={reason} />
      {helper ? <p className="platform-admin__metric-card-helper">{helper}</p> : null}
    </article>
  );
}
