import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RANGE_KEY,
  RANGE_KEYS,
  RANGE_OPTIONS,
  filterByRange,
  isRangeKey,
  rangeOptionAriaLabel,
  rangeToDays,
} from '../../src/utils/range';

const DAY = 24 * 60 * 60 * 1000;
const BASE = Date.parse('2026-06-01T00:00:00.000Z');

function series(days: number[]): Array<{ ts: string; value: number }> {
  return days.map((offset) => ({
    ts: new Date(BASE + offset * DAY).toISOString(),
    value: offset,
  }));
}

describe('range metadata', () => {
  it('lists the five supported ranges in order', () => {
    expect(RANGE_KEYS).toEqual(['7d', '30d', '90d', '180d', 'all']);
    expect(RANGE_OPTIONS.map((option) => option.days)).toEqual([
      7, 30, 90, 180, null,
    ]);
    expect(DEFAULT_RANGE_KEY).toBe('90d');
  });

  it('validates raw URL values', () => {
    expect(isRangeKey('7d')).toBe(true);
    expect(isRangeKey('all')).toBe(true);
    expect(isRangeKey('14d')).toBe(false);
    expect(isRangeKey(null)).toBe(false);
    expect(isRangeKey(undefined)).toBe(false);
    expect(isRangeKey('')).toBe(false);
  });

  it('maps a range to its window length', () => {
    expect(rangeToDays('7d')).toBe(7);
    expect(rangeToDays('180d')).toBe(180);
    expect(rangeToDays('all')).toBeNull();
  });

  it('labels buttons for screen readers', () => {
    expect(rangeOptionAriaLabel({ key: '30d', label: '30D', days: 30 })).toBe(
      'Last 30 days'
    );
    expect(rangeOptionAriaLabel({ key: 'all', label: 'All', days: null })).toBe(
      'All time'
    );
  });
});

describe('filterByRange', () => {
  const points = series([0, 10, 40, 80, 89, 90]);

  it('returns a copy for the all range', () => {
    const result = filterByRange(points, 'all');
    expect(result).toEqual(points);
    expect(result).not.toBe(points);
  });

  it('keeps only points inside the window measured from the latest sample', () => {
    // Latest point is day 90; the 30-day window starts at day 60.
    expect(filterByRange(points, '30d').map((point) => point.value)).toEqual([80, 89, 90]);
    expect(filterByRange(points, '7d').map((point) => point.value)).toEqual([89, 90]);
  });

  it('includes a point exactly on the cutoff', () => {
    const windowStart = series([0, 60, 90]);
    expect(filterByRange(windowStart, '30d').map((point) => point.value)).toEqual([60, 90]);
  });

  it('handles empty and invalid series', () => {
    expect(filterByRange([], '30d')).toEqual([]);
    expect(filterByRange([{ ts: 'not-a-date' }], '30d')).toEqual([]);
    const mixed = series([0, 90]).map((point, index) =>
      index === 0 ? { ...point, ts: 'not-a-date' } : point
    );
    expect(filterByRange(mixed, '30d').map((point) => point.value)).toEqual([90]);
  });

  it('uses the newest timestamp even when the series is unsorted', () => {
    const unsorted = series([90, 0, 89, 40]);
    expect(filterByRange(unsorted, '7d').map((point) => point.value)).toEqual([90, 89]);
  });
});
