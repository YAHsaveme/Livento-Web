import { formatAdminMetric, type AdminUIAvailability } from "./metricFormatting";

export function MetricCard({ label, value, availability, unit, helper, format }: {
  label: string;
  value: number | null;
  availability: AdminUIAvailability;
  unit?: string;
  helper?: string;
  format?: (value: number) => string;
}) {
  const shown = availability === "available" && value !== null && format
    ? format(value)
    : formatAdminMetric(availability, value);
  return (
    <article className="platform-admin__metric-card tw:relative tw:min-w-0 tw:overflow-hidden" data-availability={availability}>
      <div className="platform-admin__metric-card-head">
        <h3>{label}</h3>
      </div>
      <p className="platform-admin__metric-card-value">
        <span className="platform-admin__metric-number">{shown}</span>
        {availability === "available" && unit ? <span> {unit}</span> : null}
      </p>
      {helper ? <p className="platform-admin__metric-card-helper">{helper}</p> : null}
    </article>
  );
}
