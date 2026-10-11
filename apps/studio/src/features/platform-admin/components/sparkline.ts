export interface SparklinePoint {
  x: number;
  y: number;
}

export interface SparklineGeometry {
  segments: SparklinePoint[][];
  dots: SparklinePoint[];
  measured: number;
}

const WIDTH = 100;
const TOP = 4;
const BOTTOM = 26;

/** Lays samples out by original index; a missing sample breaks the line and is never drawn as zero. */
export function sparklineGeometry(values: readonly (number | null)[]): SparklineGeometry {
  const measuredValues = values.filter(
    (value): value is number => value !== null && Number.isFinite(value),
  );
  if (measuredValues.length < 2 || values.length < 2)
    return { segments: [], dots: [], measured: measuredValues.length };
  const min = Math.min(...measuredValues);
  const span = Math.max(...measuredValues) - min || 1;
  const runs: SparklinePoint[][] = [];
  let run: SparklinePoint[] = [];
  values.forEach((value, index) => {
    if (value === null || !Number.isFinite(value)) {
      if (run.length) runs.push(run);
      run = [];
      return;
    }
    run.push({
      x: (index / (values.length - 1)) * WIDTH,
      y: BOTTOM - ((value - min) / span) * (BOTTOM - TOP),
    });
  });
  if (run.length) runs.push(run);
  return {
    segments: runs.filter((points) => points.length > 1),
    dots: runs.filter((points) => points.length === 1).map((points) => points[0]),
    measured: measuredValues.length,
  };
}
