import type { RangeKey, RangeOption } from '../types/analytics';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Default time range when `?range=` is absent or invalid. */
export const DEFAULT_RANGE_KEY: RangeKey = '90d';

/** All range keys, in display order. */
export const RANGE_KEYS: readonly RangeKey[] = ['7d', '30d', '90d', '180d', 'all'];

/** Picker options — labels are short, windows are explicit. */
export const RANGE_OPTIONS: readonly RangeOption[] = [
  { key: '7d', label: '7D', days: 7 },
  { key: '30d', label: '30D', days: 30 },
  { key: '90d', label: '90D', days: 90 },
  { key: '180d', label: '180D', days: 180 },
  { key: 'all', label: 'All', days: null },
];

/** Type guard for a raw `?range=` value. */
export function isRangeKey(value: string | null | undefined): value is RangeKey {
  return value !== null && value !== undefined && RANGE_KEYS.includes(value as RangeKey);
}

/** Window length in days for every range key; `null` for `all`. */
const RANGE_DAYS: Record<RangeKey, number | null> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '180d': 180,
  all: null,
};

/** Window length in days for a range key; `null` for `all`. */
export function rangeToDays(range: RangeKey): number | null {
  return RANGE_DAYS[range];
}

/** Accessible name for a picker button. */
export function rangeOptionAriaLabel(option: RangeOption): string {
  return option.days === null ? 'All time' : `Last ${option.days} days`;
}

/**
 * Filters a chronological series to the last `range` window, measured from
 * the **latest collected point** (not wall-clock time) so a paused collector
 * never produces an empty chart.
 *
 * `all` (and an empty series) returns a copy of the input.
 */
export function filterByRange<T extends { ts: string }>(
  points: readonly T[],
  range: RangeKey
): T[] {
  if (points.length === 0) return [];
  const days = rangeToDays(range);
  if (days === null) return [...points];

  let latestMs = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    const ms = Date.parse(point.ts);
    if (Number.isFinite(ms) && ms > latestMs) latestMs = ms;
  }
  if (!Number.isFinite(latestMs)) return [];

  const cutoff = latestMs - days * DAY_MS;
  return points.filter((point) => {
    const ms = Date.parse(point.ts);
    return Number.isFinite(ms) && ms >= cutoff;
  });
}

/**
 * Longest series a line/area chart draws before it is downsampled.
 *
 * ~650 points (six months at a 6-hour cadence) render fine in Recharts, so the
 * budget only kicks in for multi-year "All" ranges. Heatmaps and tables are
 * never downsampled — they are the data, not a picture of it.
 */
export const MAX_CHART_POINTS = 800;

/**
 * Largest-Triangle-Three-Buckets downsampling.
 *
 * Keeps the first and last point plus, in every bucket, the point that
 * preserves the visual shape (largest triangle area), so spikes and dips
 * survive while the point count drops. Series that already fit, or that contain
 * a value the accessor cannot turn into a finite number, are returned unchanged
 * — a chart must never silently drop a point it could not measure.
 */
export function downsampleLttb<T extends { ts: string }>(
  points: readonly T[],
  maxPoints: number = MAX_CHART_POINTS,
  getValue: (point: T) => number | null | undefined
): T[] {
  if (maxPoints < 3 || points.length <= maxPoints) return [...points];

  const xs = points.map((point) => Date.parse(point.ts));
  const ys = points.map((point) => getValue(point));
  if (
    xs.some((x) => !Number.isFinite(x)) ||
    ys.some((y) => y === null || y === undefined || !Number.isFinite(y))
  ) {
    return [...points];
  }

  const values = ys as number[];
  const sampled: T[] = [points[0]];
  // The two endpoints are always kept, so the buckets only cover the middle.
  const bucketCount = maxPoints - 2;
  const bucketSize = (points.length - 2) / bucketCount;

  let anchor = 0;
  for (let bucket = 0; bucket < bucketCount; bucket += 1) {
    const rangeStart = Math.floor(bucket * bucketSize) + 1;
    const rangeEnd = Math.min(
      points.length - 1,
      Math.floor((bucket + 1) * bucketSize) + 1
    );

    // Average point of the next bucket — the third corner of the triangle.
    const nextStart = rangeEnd;
    const nextEnd = Math.min(
      points.length,
      Math.floor((bucket + 2) * bucketSize) + 1
    );
    let avgX = 0;
    let avgY = 0;
    const nextLength = Math.max(1, nextEnd - nextStart);
    for (let index = nextStart; index < nextEnd; index += 1) {
      avgX += xs[index];
      avgY += values[index];
    }
    avgX /= nextLength;
    avgY /= nextLength;

    let bestArea = -1;
    let bestIndex = rangeStart;
    for (let index = rangeStart; index < Math.max(rangeEnd, rangeStart + 1); index += 1) {
      const area = Math.abs(
        (xs[anchor] - avgX) * (values[index] - values[anchor]) -
          (xs[anchor] - xs[index]) * (avgY - values[anchor])
      );
      if (area > bestArea) {
        bestArea = area;
        bestIndex = index;
      }
    }

    sampled.push(points[bestIndex]);
    anchor = bestIndex;
  }

  sampled.push(points[points.length - 1]);
  return sampled;
}

