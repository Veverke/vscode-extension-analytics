import { describe, expect, it } from 'vitest';
import type { DataPoint } from '../../src/types/schema';
import { downsampleLttb, MAX_CHART_POINTS } from '../../src/utils/range';
import { makeSeries } from './helpers/series';

const installs = (point: DataPoint): number => point.marketplace.installs;

describe('downsampleLttb', () => {
  it('returns the series unchanged when it already fits the budget', () => {
    const data = makeSeries({ count: 50 });
    const result = downsampleLttb(data, MAX_CHART_POINTS, installs);

    expect(result).not.toBe(data); // a copy, never the caller's array
    expect(result).toEqual(data);
  });

  it('returns the series unchanged when the budget is too small to sample', () => {
    const data = makeSeries({ count: 20 });
    expect(downsampleLttb(data, 2, installs)).toEqual(data);
  });

  it('reduces a long series to the budget while keeping both endpoints', () => {
    const data = makeSeries({ count: 1_000 });

    const result = downsampleLttb(data, 100, installs);

    expect(result.length).toBeLessThanOrEqual(100);
    expect(result[0]).toEqual(data[0]);
    expect(result[result.length - 1]).toEqual(data[data.length - 1]);
  });

  it('keeps an isolated spike that the shape depends on', () => {
    const data = makeSeries({ count: 500, installsAt: 1_000, installsStep: 0 });
    const spikeIndex = 250;
    const withSpike = data.map((point, index) =>
      index === spikeIndex
        ? { ...point, marketplace: { ...point.marketplace, installs: 9_999 } }
        : point
    );

    const result = downsampleLttb(withSpike, 60, installs);

    expect(result.some((point) => point.marketplace.installs === 9_999)).toBe(true);
  });

  it('never drops a point when a value cannot be measured', () => {
    const data = makeSeries({ count: 400 });
    const withGap = data.map((point, index) =>
      index === 10
        ? { ...point, marketplace: { ...point.marketplace, averageRating: undefined } }
        : point
    );

    const result = downsampleLttb(withGap, 50, (point) => point.marketplace.averageRating);

    // `undefined` ratings reach the accessor as `undefined`, so the whole series
    // is returned rather than silently losing the gap.
    expect(result).toEqual(withGap);
  });

  it('is deterministic for the same input', () => {
    const data = makeSeries({ count: 900 });
    expect(downsampleLttb(data, 80, installs)).toEqual(downsampleLttb(data, 80, installs));
  });
});
