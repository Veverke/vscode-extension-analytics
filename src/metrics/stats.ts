import type { DataPoint } from '../types/schema';

/**
 * Shared numeric helpers for the metric modules (`healthScore`, `insights`,
 * `milestones`, portfolio summary).
 *
 * Every function here is pure and defensive: non-finite inputs never propagate
 * (`NaN`/`Infinity` would show up as "NaN" in the UI), and every divisor is
 * guarded so a single bad sample cannot poison a whole score.
 */

export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const MS_PER_HOUR = 60 * 60 * 1000;

/** One dated scalar sample. */
export interface SeriesPoint {
  /** Epoch milliseconds. */
  ms: number;
  value: number;
}

/** Clamps `value` into `[min, max]`; `NaN` collapses to `min`, infinities clamp normally. */
export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Clamps a normalized component score into `[0, 1]`. */
export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

/** Arithmetic mean of `values`; `0` for an empty list. */
export function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Linearly interpolated percentile.
 *
 * @param values - Any finite numbers; non-finite entries are ignored.
 * @param p - Percentile in `[0, 1]` (e.g. `0.75` for the 75th percentile).
 * @returns The percentile, or `0` when no finite value is supplied.
 */
export function percentile(values: readonly number[], p: number): number {
  const finite = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (finite.length === 0) return 0;
  if (finite.length === 1) return finite[0];

  const position = clamp01(p) * (finite.length - 1);
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return finite[lower];

  const weight = position - lower;
  return finite[lower] * (1 - weight) + finite[upper] * weight;
}

/**
 * Builds an ascending, finite-only series from arbitrary items.
 * Items whose timestamp or value cannot be parsed are dropped.
 */
export function buildSeries<T>(
  items: readonly T[],
  toPoint: (item: T) => SeriesPoint | null
): SeriesPoint[] {
  const points: SeriesPoint[] = [];
  for (const item of items) {
    const point = toPoint(item);
    if (point && Number.isFinite(point.ms) && Number.isFinite(point.value)) {
      points.push(point);
    }
  }
  return points.sort((a, b) => a.ms - b.ms);
}

/** Marketplace install series of a time series, sorted ascending by time. */
export function installSeries(data: readonly DataPoint[]): SeriesPoint[] {
  return buildSeries(data, (point) => {
    const ms = Date.parse(point.ts);
    const installs = point.marketplace?.installs;
    if (!Number.isFinite(ms) || typeof installs !== 'number') return null;
    return { ms, value: installs };
  });
}

/** GitHub star series; points without GitHub data are dropped. */
export function starSeries(data: readonly DataPoint[]): SeriesPoint[] {
  return buildSeries(data, (point) => {
    const ms = Date.parse(point.ts);
    const stars = point.github?.stars;
    if (!Number.isFinite(ms) || typeof stars !== 'number') return null;
    return { ms, value: stars };
  });
}

/**
 * Value of the latest sample at or before `targetMs`.
 * Returns `null` when the series is empty or starts after the target, so a
 * caller can distinguish "no window available" from "value is zero".
 */
export function valueAtOrBefore(
  series: readonly SeriesPoint[],
  targetMs: number
): number | null {
  for (let index = series.length - 1; index >= 0; index--) {
    if (series[index].ms <= targetMs) return series[index].value;
  }
  return null;
}

/**
 * Average change per day between two instants.
 * Returns `null` when either endpoint is unavailable or the window is not positive.
 */
export function changePerDay(
  series: readonly SeriesPoint[],
  fromMs: number,
  toMs: number
): number | null {
  const start = valueAtOrBefore(series, fromMs);
  const end = valueAtOrBefore(series, toMs);
  const days = (toMs - fromMs) / MS_PER_DAY;
  if (start === null || end === null || !Number.isFinite(days) || days <= 0) return null;
  return (end - start) / days;
}

/** Absolute change between two instants; `null` when an endpoint is unavailable. */
export function changeBetween(
  series: readonly SeriesPoint[],
  fromMs: number,
  toMs: number
): number | null {
  const start = valueAtOrBefore(series, fromMs);
  const end = valueAtOrBefore(series, toMs);
  if (start === null || end === null) return null;
  return end - start;
}

/**
 * Relative growth between two values, e.g. `0.12` for +12 %.
 * Returns `null` when the baseline is not a positive number, because growth
 * from zero is undefined and must be shown as "not available", never as ∞.
 */
export function relativeGrowth(baseline: number, current: number): number | null {
  if (!Number.isFinite(baseline) || baseline <= 0 || !Number.isFinite(current)) return null;
  return (current - baseline) / baseline;
}
