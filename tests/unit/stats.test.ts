import { describe, expect, it } from 'vitest';
import {
  buildSeries,
  changeBetween,
  changePerDay,
  clamp,
  clamp01,
  installSeries,
  mean,
  MS_PER_DAY,
  percentile,
  relativeGrowth,
  starSeries,
  valueAtOrBefore,
} from '../../src/metrics/stats';
import { makePoint, makeSeries } from './helpers/series';

describe('clamp / clamp01', () => {
  it('clamps into range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(50, 0, 10)).toBe(10);
  });

  it('collapses non-finite input to the minimum', () => {
    expect(clamp(Number.NaN, 2, 10)).toBe(2);
    expect(clamp(Number.POSITIVE_INFINITY, 2, 10)).toBe(10);
    expect(clamp01(Number.NaN)).toBe(0);
  });

  it('clamp01 keeps values inside [0, 1]', () => {
    expect(clamp01(0.4)).toBe(0.4);
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(2)).toBe(1);
  });
});

describe('mean', () => {
  it('returns 0 for an empty list', () => {
    expect(mean([])).toBe(0);
  });

  it('returns the arithmetic mean', () => {
    expect(mean([1, 2, 3])).toBe(2);
  });
});

describe('percentile', () => {
  it('returns 0 when no finite value is supplied', () => {
    expect(percentile([], 0.75)).toBe(0);
    expect(percentile([Number.NaN], 0.5)).toBe(0);
  });

  it('returns the single value for a one-element list', () => {
    expect(percentile([7], 0.9)).toBe(7);
  });

  it('interpolates between neighbours', () => {
    expect(percentile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(percentile([0, 10], 0.25)).toBe(2.5);
  });

  it('returns an exact element when the position lands on an index', () => {
    expect(percentile([1, 2, 3], 0.5)).toBe(2);
  });

  it('ignores non-finite entries and clamps p', () => {
    expect(percentile([1, Number.NaN, 3], 0.5)).toBe(2);
    expect(percentile([1, 2, 3], -1)).toBe(1);
    expect(percentile([1, 2, 3], 5)).toBe(3);
  });
});

describe('buildSeries', () => {
  it('drops invalid points and sorts ascending', () => {
    const series = buildSeries(
      [
        { ms: 20, value: 2 },
        { ms: Number.NaN, value: 5 },
        { ms: 10, value: Number.POSITIVE_INFINITY },
        { ms: 10, value: 1 },
      ],
      (item) => item
    );
    expect(series).toEqual([{ ms: 10, value: 1 }, { ms: 20, value: 2 }]);
  });

  it('drops items the mapper rejects', () => {
    const series = buildSeries([1, 2, 3], (item) => (item === 2 ? null : { ms: item, value: item }));
    expect(series).toHaveLength(2);
  });
});

describe('installSeries / starSeries', () => {
  it('extracts Marketplace installs', () => {
    const data = [makePoint('2026-01-02T00:00:00Z', { installs: 20 }), makePoint('2026-01-01T00:00:00Z', { installs: 10 })];
    expect(installSeries(data)).toEqual([
      { ms: Date.parse('2026-01-01T00:00:00Z'), value: 10 },
      { ms: Date.parse('2026-01-02T00:00:00Z'), value: 20 },
    ]);
  });

  it('skips unparsable timestamps', () => {
    const data = [makePoint('not-a-date', { installs: 10 })];
    expect(installSeries(data)).toEqual([]);
  });

  it('extracts GitHub stars and skips points without GitHub data', () => {
    const data = makeSeries({ count: 3, starsAt: 5, starsStep: 2 });
    expect(starSeries(data).map((point) => point.value)).toEqual([5, 7, 9]);

    const noGithub = makeSeries({ count: 2 });
    expect(starSeries(noGithub)).toEqual([]);
  });
});

describe('valueAtOrBefore', () => {
  const series = [
    { ms: 100, value: 1 },
    { ms: 200, value: 2 },
    { ms: 300, value: 3 },
  ];

  it('returns the latest value at or before the target', () => {
    expect(valueAtOrBefore(series, 200)).toBe(2);
    expect(valueAtOrBefore(series, 250)).toBe(2);
    expect(valueAtOrBefore(series, 1000)).toBe(3);
  });

  it('returns null when the series is empty or starts after the target', () => {
    expect(valueAtOrBefore([], 100)).toBeNull();
    expect(valueAtOrBefore(series, 50)).toBeNull();
  });
});

describe('changePerDay / changeBetween / relativeGrowth', () => {
  const series = [
    { ms: 0, value: 100 },
    { ms: 10 * MS_PER_DAY, value: 200 },
  ];

  it('computes the per-day change', () => {
    expect(changePerDay(series, 0, 10 * MS_PER_DAY)).toBe(10);
  });

  it('returns null when an endpoint is unavailable or the window is not positive', () => {
    expect(changePerDay(series, -MS_PER_DAY, 0)).toBeNull();
    expect(changePerDay(series, 10 * MS_PER_DAY, 0)).toBeNull();
    expect(changePerDay([], 0, MS_PER_DAY)).toBeNull();
  });

  it('computes the absolute change', () => {
    expect(changeBetween(series, 0, 10 * MS_PER_DAY)).toBe(100);
    expect(changeBetween(series, -MS_PER_DAY, 0)).toBeNull();
  });

  it('computes relative growth and rejects non-positive baselines', () => {
    expect(relativeGrowth(100, 150)).toBeCloseTo(0.5);
    expect(relativeGrowth(0, 150)).toBeNull();
    expect(relativeGrowth(Number.NaN, 150)).toBeNull();
    expect(relativeGrowth(100, Number.NaN)).toBeNull();
  });
});
