import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { RangeKey } from '../types/analytics';
import { DEFAULT_RANGE_KEY, isRangeKey } from '../utils/range';

export interface UseRangeParamResult {
  /** Validated range from `?range=`, falling back to the default. */
  range: RangeKey;
  /** Writes the range to the URL (defaults are removed from the URL). */
  setRange: (range: RangeKey) => void;
}

/**
 * Reads and writes the shared `?range=` parameter. Because the value lives in
 * the URL, every workspace link that preserves the query string keeps the
 * user's selection.
 */
export function useRangeParam(): UseRangeParamResult {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawRange = searchParams.get('range');
  const range = isRangeKey(rawRange) ? rawRange : DEFAULT_RANGE_KEY;

  const setRange = useCallback(
    (nextRange: RangeKey) => {
      setSearchParams(
        (previous) => {
          const params = new URLSearchParams(previous);
          if (nextRange === DEFAULT_RANGE_KEY) {
            params.delete('range');
          } else {
            params.set('range', nextRange);
          }
          return params;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  return { range, setRange };
}
