import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useInsights } from '../../src/hooks/useInsights';
import { createMetricClock } from '../../src/utils/metricClock';
import { makeSeries } from './helpers/series';

const START = '2026-01-01T00:00:00.000Z';

/** Ten quiet, complete samples → exactly the baseline insight fires. */
function quietInput(extensionId = 'test.ext') {
  const data = makeSeries({
    count: 10,
    startIso: START,
    installsAt: 1_000,
    installsStep: 10,
    downloadsAt: 400,
    starsAt: 20,
    rating: 4.6,
    ratingCount: 12,
  });
  return {
    data,
    releases: [],
    clock: createMetricClock(data, Date.parse(data[data.length - 1].ts)),
    extensionId,
  };
}

describe('useInsights', () => {
  it('returns the full sorted feed when no limit is given', () => {
    const input = quietInput();
    const { result } = renderHook(() => useInsights(input));

    expect(result.current).toHaveLength(1);
    expect(result.current[0].id).toBe('baseline');
    expect(result.current[0].actionHref).toBe('/extension/test.ext/growth');
  });

  it('caps the feed at the requested limit', () => {
    const input = quietInput();
    const { result } = renderHook(() => useInsights(input, 0));

    expect(result.current).toEqual([]);
  });

  it('treats a negative limit as zero instead of slicing from the end', () => {
    const input = quietInput();
    const { result } = renderHook(() => useInsights(input, -2));

    expect(result.current).toEqual([]);
  });

  it('returns an empty feed for an extension with no collected data', () => {
    const { result } = renderHook(() =>
      useInsights({ data: [], releases: [], extensionId: 'empty.ext' })
    );

    expect(result.current).toEqual([]);
  });

  it('memoizes by data, releases, clock, extension id, and limit', () => {
    const input = quietInput();
    const { result, rerender } = renderHook(
      (props: { limit?: number }) => useInsights(input, props.limit),
      { initialProps: { limit: 3 } }
    );

    const first = result.current;
    rerender({ limit: 3 });
    expect(result.current).toBe(first);

    rerender({ limit: 1 });
    expect(result.current).not.toBe(first);
    expect(result.current).toHaveLength(1);
  });
});
