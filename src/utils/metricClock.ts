import type { MetricClock } from '../types/analytics';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Builds the injectable `MetricClock` for a series: "now" is the latest
 * collected sample, never wall-clock time. `hoursSinceLatestPoint` relates
 * that sample to the actual render time so staleness can be surfaced.
 */
export function createMetricClock(
  points: readonly { ts: string }[],
  nowMs: number = Date.now()
): MetricClock {
  let latestTs = '';
  let latestMs = Number.NEGATIVE_INFINITY;

  for (const point of points) {
    const ms = Date.parse(point.ts);
    if (Number.isFinite(ms) && ms > latestMs) {
      latestMs = ms;
      latestTs = point.ts;
    }
  }

  if (!Number.isFinite(latestMs)) {
    return { asOf: '', asOfMs: 0, hoursSinceLatestPoint: 0 };
  }

  return {
    asOf: latestTs,
    asOfMs: latestMs,
    hoursSinceLatestPoint: Math.max(0, (nowMs - latestMs) / HOUR_MS),
  };
}
