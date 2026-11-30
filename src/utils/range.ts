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
