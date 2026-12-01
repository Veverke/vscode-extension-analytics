import { useMemo } from 'react';
import type { Insight } from '../types/analytics';
import { computeInsights, type InsightInput } from '../metrics/insights';

/**
 * Memoized rule-based insights for a workspace.
 *
 * @param input - Series, releases, clock and extension id (used for action links).
 * @param limit - Optional cap (the Overview shows the top 3).
 */
export function useInsights(input: InsightInput, limit?: number): Insight[] {
  return useMemo(() => {
    const insights = computeInsights(input);
    if (typeof limit !== 'number') return insights;
    return insights.slice(0, Math.max(0, limit));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    input.data,
    input.releases,
    input.events,
    input.clock,
    input.extensionId,
    input.search,
    input.goal,
    input.benchmark,
    limit,
  ]);
}
