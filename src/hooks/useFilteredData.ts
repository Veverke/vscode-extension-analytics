import { useMemo } from 'react';
import type { RangeKey } from '../types/analytics';
import { filterByRange } from '../utils/range';

/**
 * Returns the subset of `data` inside the selected range. The input array is
 * never mutated and the result is memoized per (data, range) pair.
 */
export function useFilteredData<T extends { ts: string }>(
  data: readonly T[],
  range: RangeKey
): T[] {
  return useMemo(() => filterByRange(data, range), [data, range]);
}
