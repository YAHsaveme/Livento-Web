import { adminTimestampNanos, type AdminOverviewV2 } from "./contracts.ts";
import type { TrendPoint } from "./components/metricFormatting.ts";
import { vietnamOffsetMs, vietnamPeriodStart } from "./query.ts";

function nextBucket(start: number, bucket: AdminOverviewV2["bucket"]): number {
  const local = new Date(start + vietnamOffsetMs);
  if (bucket === "year") local.setUTCFullYear(local.getUTCFullYear() + 1);
  else if (bucket === "month") local.setUTCMonth(local.getUTCMonth() + 1);
  else local.setUTCDate(local.getUTCDate() + (bucket === "week" ? 7 : 1));
  return local.getTime() - vietnamOffsetMs;
}

export function signupTrendPoints(
  data: Pick<
    AdminOverviewV2,
    "bucket" | "signup_series" | "window" | "observed_at" | "new_users" | "time_zone"
  >,
): TrendPoint[] {
  const { bucket, signup_series: series, window, observed_at, new_users } = data;
  const label = new Intl.DateTimeFormat("vi-VN", {
    timeZone: data.time_zone,
    year: "numeric",
    month: bucket === "year" ? undefined : "numeric",
    day: bucket === "day" || bucket === "week" ? "numeric" : undefined,
  });
  if (!series.length) return [];

  const start = vietnamPeriodStart(new Date(window.from), bucket).getTime();
  const from = adminTimestampNanos(window.from);
  const to = adminTimestampNanos(window.to);
  const observed = adminTimestampNanos(observed_at);
  const nanos = (ms: number) => BigInt(ms) * 1_000_000n;
  const counts = new Map(series.map(({ at, users }) => [adminTimestampNanos(at), users]));
  const periods: { start: number; fullyCovered: boolean }[] = [];
  for (let at = start; nanos(at) < to && periods.length < 367;) {
    const end = nextBucket(at, bucket);
    periods.push({
      start: at,
      fullyCovered: nanos(at) >= from && nanos(end) <= to && nanos(end) <= observed,
    });
    at = end;
  }

  // Synthetic previews can contain samples that are not calendar bucket starts.
  // Keep their supplied readings without inferring coverage.
  const aligned =
    counts.size === series.length &&
    periods.filter(({ start }) => counts.has(nanos(start))).length === counts.size;
  if (!aligned)
    return series.map(({ at, users }) => ({ label: label.format(new Date(at)), value: users }));

  // The API groups the same snapshot and filtered window used to count new_users.
  // Reconciliation proves no positive group was omitted, even at the SQL row cap.
  const total = series.reduce((sum, point) => sum + point.users, 0);
  const complete = Number.isSafeInteger(new_users) && total === new_users;
  return periods.map(({ start, fullyCovered }) => ({
    label: label.format(start),
    value: counts.get(nanos(start)) ?? (complete && fullyCovered ? 0 : null),
  }));
}
