import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
  buildWorkspaceMetrics,
  metricNowMs,
  useWorkspaceMetrics,
} from '../../src/hooks/useWorkspaceMetrics';
import { createMetricClock } from '../../src/utils/metricClock';
import type { ReleaseEntry } from '../../src/types/schema';
import { makeSeries } from './helpers/series';

const START = '2026-01-01T00:00:00.000Z';
const HOUR_MS = 60 * 60 * 1000;

/** 61 daily samples: installs grow by 10/day, so the 30-day gain is 300. */
function sixtyDays() {
  return makeSeries({ count: 61, startIso: START, installsAt: 1_000, installsStep: 10 });
}

function freshClock(data: ReturnType<typeof makeSeries>) {
  return createMetricClock(data, Date.parse(data[data.length - 1].ts));
}

describe('metricNowMs', () => {
  it('derives wall-clock time from the clock without reading the system time', () => {
    const clock = { asOf: START, asOfMs: Date.parse(START), hoursSinceLatestPoint: 6 };
    expect(metricNowMs(clock)).toBe(Date.parse(START) + 6 * HOUR_MS);
  });

  it('equals the reference instant for a fresh clock', () => {
    const clock = { asOf: START, asOfMs: Date.parse(START), hoursSinceLatestPoint: 0 };
    expect(metricNowMs(clock)).toBe(clock.asOfMs);
  });
});

describe('buildWorkspaceMetrics', () => {
  it('computes growth, milestones, health, and momentum in one pass', () => {
    const data = sixtyDays();
    const clock = freshClock(data);
    const metrics = buildWorkspaceMetrics({ data, releases: [], clock });

    expect(metrics.growth30d).toBeCloseTo(300 / 1_300, 10);
    expect(metrics.installsGain30d).toBe(300);
    expect(metrics.milestones).toHaveLength(7);
    expect(metrics.nextMilestone?.target).toBe(5_000);
    expect(metrics.reachedMilestones).toBe(3);
    expect(metrics.health.components).toHaveLength(6);
    expect(metrics.health.insufficientData).toBe(false);
    expect(metrics.momentum.score).toBeGreaterThan(50);
  });

  it('reports unknown growth when there is no complete 30-day window', () => {
    const data = makeSeries({ count: 5, startIso: START, installsAt: 100, installsStep: 10 });
    const metrics = buildWorkspaceMetrics({ data, clock: freshClock(data) });

    expect(metrics.growth30d).toBeNull();
    expect(metrics.installsGain30d).toBeNull();
    expect(metrics.health.insufficientData).toBe(true);
  });

  it('handles an empty series without throwing', () => {
    const metrics = buildWorkspaceMetrics({
      data: [],
      clock: { asOf: '', asOfMs: 0, hoursSinceLatestPoint: 0 },
    });

    expect(metrics.growth30d).toBeNull();
    expect(metrics.installsGain30d).toBeNull();
    expect(metrics.nextMilestone?.target).toBe(100);
    expect(metrics.reachedMilestones).toBe(0);
    expect(metrics.health.confidence).toBe('preliminary');
    expect(metrics.momentum.score).toBe(50);
  });

  it('marks every milestone reached past the top target', () => {
    const data = makeSeries({ count: 2, startIso: START, installsAt: 60_000, installsStep: 1_000 });
    const metrics = buildWorkspaceMetrics({ data, clock: freshClock(data) });

    expect(metrics.nextMilestone).toBeNull();
    expect(metrics.reachedMilestones).toBe(7);
  });
});

describe('useWorkspaceMetrics', () => {
  it('memoizes the result for unchanged inputs', () => {
    const data = sixtyDays();
    const clock = freshClock(data);
    // A stable releases reference, exactly as the workspace context provides it.
    const releases: ReleaseEntry[] = [];
    const { result, rerender } = renderHook(
      (props: { data: ReturnType<typeof makeSeries>; clock: typeof clock }) =>
        useWorkspaceMetrics({ data: props.data, releases, clock: props.clock }),
      { initialProps: { data, clock } }
    );

    const first = result.current;
    rerender({ data, clock });
    expect(result.current).toBe(first);
  });

  it('recomputes when the data changes', () => {
    const data = sixtyDays();
    const clock = freshClock(data);
    const { result, rerender } = renderHook(
      (props: { data: ReturnType<typeof makeSeries> }) =>
        useWorkspaceMetrics({ data: props.data, clock }),
      { initialProps: { data } }
    );

    const longer = makeSeries({ count: 61, startIso: START, installsAt: 1_000, installsStep: 20 });
    rerender({ data: longer });

    expect(result.current.installsGain30d).toBe(600);
  });
});
